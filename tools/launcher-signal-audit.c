#define _GNU_SOURCE
#include <node_api.h>
#include <signal.h>
#include <stdatomic.h>
#include <stdint.h>
#include <unistd.h>
#include <fcntl.h>
#include <errno.h>
#include <time.h>
#include <sched.h>

/* No JS, allocation, filesystem access or process inspection in the handler.
 * One nonblocking PIPE_BUF-sized write, then the original disposition. */
static const int signals[2] = { SIGTERM, SIGINT };
static struct sigaction previous[2];
static int descriptors[2] = {-1, -1}, installed, attempted;
static _Atomic int enabled, executing, lost;
typedef struct { int64_t number, code, sender, uid, receiver, sec, nsec; } record;
_Static_assert(sizeof(record) == 56, "JS record wire layout");
_Static_assert(ATOMIC_INT_LOCK_FREE == 2, "signal handler requires lock-free atomics");

static void observe(int number, siginfo_t *info, void *context) {
  int saved_errno = errno;
  int index = number == SIGTERM ? 0 : 1;
  atomic_fetch_add(&executing, 1);
  if (atomic_load(&enabled)) {
    struct timespec now;
    if (clock_gettime(CLOCK_REALTIME, &now) == 0) {
      /* si_pid/si_uid are meaningful for user-generated signals only. */
      int user = info && (info->si_code == SI_USER || info->si_code == SI_QUEUE || info->si_code == SI_TKILL);
      record row = {number, info ? info->si_code : INT32_MAX,
        user ? info->si_pid : -1, user ? (int64_t)info->si_uid : -1,
        getpid(), now.tv_sec, now.tv_nsec};
      if (write(descriptors[1], &row, sizeof row) != sizeof row) atomic_store(&lost, 1);
    } else atomic_store(&lost, 1);
  }
  errno = saved_errno;
  if (previous[index].sa_flags & SA_SIGINFO) previous[index].sa_sigaction(number, info, context);
  else previous[index].sa_handler(number);
  atomic_fetch_sub(&executing, 1);
  errno = saved_errno;
}

static void quiesce(void) {
  if (!installed) return;
  atomic_store(&enabled, 0);
  for (int i = 0; i < 2; i++) {
    struct sigaction current;
    if (sigaction(signals[i], NULL, &current) == 0 &&
        (current.sa_flags & SA_SIGINFO) && current.sa_sigaction == observe)
      sigaction(signals[i], &previous[i], NULL);
  }
  /* A handler already dispatched on another thread must finish its write
   * before closing FDs. Late entrants see enabled=0 and never use the FDs. */
  while (atomic_load(&executing)) sched_yield();
}
static void stop(void *unused) {
  (void)unused;
  quiesce();
  if (installed) {
    close(descriptors[0]); close(descriptors[1]);
    descriptors[0] = descriptors[1] = -1;
    installed = 0;
  }
}
static napi_value install(napi_env env, napi_callback_info cb) {
  (void)cb;
  /* Saved dispositions remain immutable even for late kernel-dispatched
   * entrants after disposal. One launcher has one cancellation lifetime. */
  if (attempted++) { napi_throw_error(env, NULL, "audit installation already attempted"); return NULL; }
  for (int i = 0; i < 2; i++) {
    if (sigaction(signals[i], NULL, &previous[i]) ||
        previous[i].sa_handler == SIG_DFL || previous[i].sa_handler == SIG_IGN ||
        (previous[i].sa_flags & SA_RESETHAND)) {
      napi_throw_error(env, NULL, "audit requires existing non-reset signal handlers"); return NULL;
    }
  }
  if (pipe2(descriptors, O_NONBLOCK | O_CLOEXEC)) {
    napi_throw_error(env, NULL, "audit pipe unavailable"); return NULL;
  }
  installed = 1; atomic_store(&lost, 0); atomic_store(&enabled, 1);
  for (int i = 0; i < 2; i++) {
    struct sigaction action = previous[i];
    action.sa_flags |= SA_SIGINFO; action.sa_sigaction = observe;
    if (sigaction(signals[i], &action, NULL)) {
      stop(NULL); napi_throw_error(env, NULL, "audit sigaction unavailable"); return NULL;
    }
  }
  napi_value value; napi_get_undefined(env, &value); return value;
}
static napi_value drain(napi_env env, napi_callback_info cb) {
  (void)cb;
  record rows[128]; size_t count = 0;
  if (installed) {
    while (count < 128) {
      ssize_t n = read(descriptors[0], &rows[count], sizeof(record));
      if (n == sizeof(record)) count++;
      else if (n < 0 && errno == EINTR) continue;
      else { if (n >= 0 || errno != EAGAIN) atomic_store(&lost, 1); break; }
    }
  }
  napi_value result, data, missing;
  /* A final disposal drain is bounded. Never silently discard a possible
   * tail beyond that bound; callers report UNKNOWN in this case. */
  if (count == 128) atomic_store(&lost, 1);
  napi_create_object(env, &result);
  napi_create_buffer_copy(env, count * sizeof(record), rows, NULL, &data);
  napi_get_boolean(env, atomic_exchange(&lost, 0), &missing);
  napi_set_named_property(env, result, "data", data);
  napi_set_named_property(env, result, "lost", missing);
  return result;
}
static napi_value dispose(napi_env env, napi_callback_info cb) {
  quiesce();
  napi_value value = drain(env, cb);
  stop(NULL);
  return value;
}
static napi_value init(napi_env env, napi_value exports) {
  napi_property_descriptor methods[] = {
    {"install", NULL, install, NULL, NULL, NULL, napi_default, NULL},
    {"drain", NULL, drain, NULL, NULL, NULL, napi_default, NULL},
    {"dispose", NULL, dispose, NULL, NULL, NULL, napi_default, NULL}
  };
  napi_define_properties(env, exports, 3, methods);
  napi_add_env_cleanup_hook(env, stop, NULL);
  return exports;
}
NAPI_MODULE(NODE_GYP_MODULE_NAME, init)
