// Optional Linux CPU-write observer for the Node recorder. No guest code or
// address is interpreted here: N-API supplies the actual Buffer backing store.
#include <node_api.h>
#include <unistd.h>
#include <fcntl.h>
#include <sys/mman.h>
#include <sys/socket.h>
#include <sys/un.h>
#include <cstdint>
#include <cerrno>
#include <mutex>
#include <vector>
#include <cstring>
#include <cstdio>
#include <cstddef>

namespace {
constexpr uint64_t dirty = uint64_t(1) << 55;
std::mutex trackerLock;
uint64_t epoch = 0;
int ownerSocket = -1;
bool supported = false;
size_t pageSize = 0;

bool readAll(int fd, void* dst, size_t size, uint64_t offset) {
  auto* p = static_cast<char*>(dst);
  while (size) {
    ssize_t n = pread(fd, p, size, offset);
    if (n < 0 && errno == EINTR) continue;
    if (n <= 0) return false;
    p += n; size -= n; offset += n;
  }
  return true;
}

void initialize() {
  // There can be several physical copies of a .node library in one process.
  // Claim a process-unique abstract socket BEFORE resetting PTEs. Another
  // copy must fail closed, rather than invisibly reset this copy's trackers.
  if (ownerSocket < 0) {
    int fd = socket(AF_UNIX, SOCK_DGRAM | SOCK_CLOEXEC, 0);
    if (fd < 0) { supported = false; return; }
    sockaddr_un name{}; name.sun_family = AF_UNIX;
    int n = std::snprintf(name.sun_path + 1, sizeof(name.sun_path) - 1,
        "wine-page-observer-%ld", long(getpid()));
    if (n <= 0 || size_t(n) >= sizeof(name.sun_path) - 1 ||
        bind(fd, reinterpret_cast<sockaddr*>(&name), offsetof(sockaddr_un, sun_path) + 1 + n)) {
      close(fd); supported = false; return;
    }
    ownerSocket = fd;
  }
  // Invalidate every existing observer BEFORE any process-wide reset. Its
  // next query throws and the JS recorder performs a full comparison BEFORE
  // consuming the crossing; older pending writes cannot disappear.
  ++epoch;
  supported = false;
  const long ps = sysconf(_SC_PAGESIZE);
  if (ps <= 0 || 65536 % ps) return;
  pageSize = size_t(ps);
  auto* probe = static_cast<volatile char*>(mmap(nullptr, pageSize,
      PROT_READ | PROT_WRITE, MAP_PRIVATE | MAP_ANONYMOUS, -1, 0));
  if (probe == MAP_FAILED) return;
  probe[0] = 1;
  const int pm = open("/proc/self/pagemap", O_RDONLY | O_CLOEXEC);
  const int cr = open("/proc/self/clear_refs", O_WRONLY | O_CLOEXEC);
  uint64_t word = 0;
  const uint64_t off = (reinterpret_cast<uintptr_t>(probe) / pageSize) * 8;
  if (pm >= 0 && cr >= 0 && write(cr, "4", 1) == 1 &&
      readAll(pm, &word, 8, off) && !(word & dirty)) {
    probe[0] = 2;
    supported = readAll(pm, &word, 8, off) && (word & dirty);
  }
  if (cr >= 0) close(cr);
  if (pm >= 0) close(pm);
  munmap(const_cast<char*>(probe), pageSize);
}

struct Observer {
  void* data;
  size_t size;
  int fd;
  napi_ref ref;
  uint64_t epoch;
  std::vector<uint64_t> entries;
};
napi_value fail(napi_env env, const char* message) {
  napi_throw_error(env, nullptr, message); return nullptr;
}
void finalize(napi_env env, void* value, void*) {
  auto* o = static_cast<Observer*>(value);
  if (o->fd >= 0) close(o->fd);
  if (o->ref) napi_delete_reference(env, o->ref);
  delete o;
}
napi_value create(napi_env env, napi_callback_info info) {
  std::lock_guard<std::mutex> guard(trackerLock);
  size_t argc = 1, size = 0; napi_value argv[1]; void* data = nullptr;
  napi_get_cb_info(env, info, &argc, argv, nullptr, nullptr);
  bool isBuffer = false;
  if (argc != 1 || napi_is_buffer(env, argv[0], &isBuffer) != napi_ok || !isBuffer ||
      napi_get_buffer_info(env, argv[0], &data, &size) != napi_ok || !size || size % 65536)
    return fail(env, "page observer requires a whole Wasm memory Buffer");
  initialize();
  if (!supported) return fail(env, "Linux soft-dirty self-test unavailable");
  const uintptr_t base = reinterpret_cast<uintptr_t>(data);
  if (base % pageSize) return fail(env, "Wasm backing store is not page aligned");
  int fd = open("/proc/self/pagemap", O_RDONLY | O_CLOEXEC);
  if (fd < 0) return fail(env, "pagemap open failed");
  auto* o = new Observer{data, size, fd, nullptr, epoch, std::vector<uint64_t>(size / pageSize)};
  napi_create_reference(env, argv[0], 1, &o->ref);
  napi_value result;
  napi_create_external(env, o, finalize, nullptr, &result);
  return result;
}
napi_value sample(napi_env env, napi_callback_info info) {
  std::lock_guard<std::mutex> guard(trackerLock);
  size_t argc = 2; napi_value argv[2]; Observer* o = nullptr;
  napi_get_cb_info(env, info, &argc, argv, nullptr, nullptr);
  void* data = nullptr; size_t size = 0;
  if (argc != 2 || napi_get_value_external(env, argv[0], reinterpret_cast<void**>(&o)) != napi_ok || !o ||
      napi_get_buffer_info(env, argv[1], &data, &size) != napi_ok || data != o->data || size != o->size || o->fd < 0)
    return fail(env, "page observer backing store changed or closed");
  if (o->epoch != epoch) return fail(env, "page observer epoch invalidated by another baseline");
  const uint64_t offset = (reinterpret_cast<uintptr_t>(data) / pageSize) * 8;
  if (!readAll(o->fd, o->entries.data(), o->entries.size() * 8, offset))
    return fail(env, "pagemap read failed");
  napi_value buffer, result; void* flags = nullptr;
  napi_create_arraybuffer(env, size / 65536, &flags, &buffer);
  auto* bytes = static_cast<uint8_t*>(flags);
  std::memset(bytes, 0, size / 65536);
  for (size_t p = 0; p < o->entries.size(); ++p)
    if (o->entries[p] & dirty) bytes[(p * pageSize) / 65536] = 1;
  napi_create_typedarray(env, napi_uint8_array, size / 65536, buffer, 0, &result);
  return result;
}
napi_value stop(napi_env env, napi_callback_info info) {
  std::lock_guard<std::mutex> guard(trackerLock);
  size_t argc = 1; napi_value argv[1], result; Observer* o = nullptr;
  napi_get_cb_info(env, info, &argc, argv, nullptr, nullptr);
  if (argc != 1 || napi_get_value_external(env, argv[0], reinterpret_cast<void**>(&o)) != napi_ok || !o)
    return fail(env, "invalid page observer");
  if (o->fd >= 0) { close(o->fd); o->fd = -1; }
  if (o->ref) { napi_delete_reference(env, o->ref); o->ref = nullptr; }
  napi_get_undefined(env, &result); return result;
}
// Test the reason shared memory cannot use one backing-address PTE range as
// complete writer authority. Run FIRST in a fresh process, before any observer.
// Both disk-backed mappings refer to the SAME bytes. A write through the
// second alias need not dirty the first alias's PTE.
napi_value aliasCounterexample(napi_env env, napi_callback_info info) {
  std::lock_guard<std::mutex> guard(trackerLock);
  size_t argc = 1; napi_value argv[1], result; int32_t fd = -1;
  napi_get_cb_info(env, info, &argc, argv, nullptr, nullptr);
  if (argc != 1 || napi_get_value_int32(env, argv[0], &fd) != napi_ok || fd < 0)
    return fail(env, "alias counterexample requires an owned fixture fd");
  const size_t size = size_t(sysconf(_SC_PAGESIZE));
  if (ftruncate(fd, size)) return fail(env, "alias fixture truncate failed");
  auto* left = static_cast<volatile char*>(mmap(nullptr, size, PROT_READ | PROT_WRITE, MAP_SHARED, fd, 0));
  auto* right = static_cast<volatile char*>(mmap(nullptr, size, PROT_READ | PROT_WRITE, MAP_SHARED, fd, 0));
  if (left == MAP_FAILED || right == MAP_FAILED) {
    if (left != MAP_FAILED) munmap(const_cast<char*>(left), size);
    if (right != MAP_FAILED) munmap(const_cast<char*>(right), size);
    return fail(env, "alias fixture mapping failed");
  }
  left[0] = 1; const volatile char first = right[0]; (void)first;
  initialize();
  right[0] = 2;
  const bool sameBytes = left[0] == 2;
  int pm = open("/proc/self/pagemap", O_RDONLY | O_CLOEXEC);
  uint64_t l = 0, r = 0;
  bool read = supported && pm >= 0 &&
    readAll(pm, &l, 8, (reinterpret_cast<uintptr_t>(left) / size) * 8) &&
    readAll(pm, &r, 8, (reinterpret_cast<uintptr_t>(right) / size) * 8);
  if (pm >= 0) close(pm);
  munmap(const_cast<char*>(left), size); munmap(const_cast<char*>(right), size);
  if (!read) return fail(env, "alias fixture pagemap unavailable");
  // Bits: actual shared content, primary PTE dirty, alias PTE dirty.
  napi_create_uint32(env, (sameBytes ? 1 : 0) | (l & dirty ? 2 : 0) | (r & dirty ? 4 : 0), &result);
  return result;
}
napi_value init(napi_env env, napi_value exports) {
  const napi_property_descriptor properties[] = {
    {"create", nullptr, create, nullptr, nullptr, nullptr, napi_default, nullptr},
    {"sample", nullptr, sample, nullptr, nullptr, nullptr, napi_default, nullptr},
    {"close", nullptr, stop, nullptr, nullptr, nullptr, napi_default, nullptr},
    {"aliasCounterexample", nullptr, aliasCounterexample, nullptr, nullptr, nullptr, napi_default, nullptr}
  };
  napi_define_properties(env, exports, 4, properties);
  return exports;
}
}
NAPI_MODULE(NODE_GYP_MODULE_NAME, init)
