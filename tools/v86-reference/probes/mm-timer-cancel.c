/* Authored real-Windows reference for emulator compatibility. No CRT.
 * Deliberately tests a callback entering a CS, like SC3000 Audio. This is
 * an observation of that use, not a claim that arbitrary callback APIs are
 * documented as safe. Never use Wine as the reference. */
typedef unsigned long U32;
typedef long I32;
typedef void *HANDLE;
#define W __stdcall
#define API __declspec(dllimport)
API HANDLE W CreateFileA(const char *,U32,U32,void *,U32,U32,HANDLE);
API I32 W WriteFile(HANDLE,const void *,U32,U32 *,void *);
API I32 W FlushFileBuffers(HANDLE);
API I32 W CloseHandle(HANDLE);
API void W ExitProcess(U32);
API U32 W GetVersion(void);
API U32 W GetLastError(void);
API U32 W GetCurrentThreadId(void);
API HANDLE W GetCurrentThread(void);
API HANDLE W GetCurrentProcess(void);
API I32 W GetThreadPriority(HANDLE);
API U32 W GetPriorityClass(HANDLE);
API I32 W InterlockedIncrement(volatile I32 *);
API I32 W InterlockedCompareExchange(volatile I32 *,I32,I32);
API I32 W InterlockedExchange(volatile I32 *,I32);
API HANDLE W CreateEventA(void *,I32,I32,const char *);
API I32 W SetEvent(HANDLE);
API U32 W WaitForSingleObject(HANDLE,U32);
API HANDLE W CreateThread(void *,U32,U32(W *)(void *),void *,U32,U32 *);
API void W Sleep(U32);
typedef struct {U32 opaque[6];} CS;
API void W InitializeCriticalSection(CS *);
API void W EnterCriticalSection(CS *);
API void W LeaveCriticalSection(CS *);
API void W DeleteCriticalSection(CS *);
API U32 W timeGetTime(void);
API U32 W timeSetEvent(U32,U32,void(W *)(U32,U32,U32,U32,U32),U32,U32);
API U32 W timeKillEvent(U32);
typedef char assert32[sizeof(U32)==4 && sizeof(void *)==4 && sizeof(CS)==24?1:-1];
typedef struct {volatile I32 ready;U32 caseId,event,tick,tid,priority,processClass,value;} ROW;
typedef struct {U32 id,blocked;CS cs;HANDLE entered,done,owned,release;volatile I32 calls;} CASE;
static ROW rows[256];
static volatile I32 count,finish;
static CASE cases[2];
static HANDLE out;
static U32 ioError;
static void emit(const char *s){U32 n=0,w=0;while(s[n])n++;if(!WriteFile(out,s,n,&w,0)||w!=n)ioError=1;}
static void hex(U32 n){char b[9];U32 i;for(i=0;i<8;i++)b[i]="0123456789abcdef"[(n>>(28-i*4))&15];b[8]=0;emit(b);}
static void field(const char *s,U32 n){emit(s);hex(n);}
/* No file I/O or allocation in the callback. Publish ready last. */
static void record(U32 id,U32 event,U32 value){
  I32 n=InterlockedIncrement(&count)-1;ROW *r;
  if(n<0||n>=256)return;r=&rows[n];r->caseId=id;r->event=event;
  r->tick=timeGetTime();r->tid=GetCurrentThreadId();
  r->priority=(U32)GetThreadPriority(GetCurrentThread());
  r->processClass=GetPriorityClass(GetCurrentProcess());r->value=value;
  InterlockedExchange(&r->ready,1);
}
static void report(U32 deadline,U32 code){
  U32 i,n;if(InterlockedCompareExchange(&finish,1,0)!=0)return;
  n=(U32)count;
  emit("MMREF_BEGIN schema=1");field(" osVersionRaw=",GetVersion());
  field(" deadline=",deadline);field(" total=",n);emit("\r\n");
  if(n>256)n=256;
  for(i=0;i<n;i++){ROW *r=&rows[i];emit("ROW");field(" seq=",i);
    field(" ready=",(U32)r->ready);
    if(r->ready){field(" case=",r->caseId);field(" event=",r->event);
      field(" tick=",r->tick);field(" tid=",r->tid);field(" priority=",r->priority);
      field(" processClass=",r->processClass);field(" value=",r->value);}
    emit("\r\n");}
  emit(deadline?"MMREF_INCOMPLETE\r\n":"MMREF_END\r\n");
  if(!FlushFileBuffers(out))ioError=1;CloseHandle(out);ExitProcess(ioError?12:code);
}
static U32 W watchdog(void *unused){(void)unused;Sleep(12000);report(1,20);return 0;}
static U32 W holder(void *arg){
  CASE *c=arg;U32 w;EnterCriticalSection(&c->cs);record(c->id,2,0);
  SetEvent(c->owned);w=WaitForSingleObject(c->release,5000);record(c->id,3,w);
  Sleep(250);record(c->id,4,0);LeaveCriticalSection(&c->cs);record(c->id,5,0);return 0;
}
static void W callback(U32 timer,U32 msg,U32 user,U32 dw1,U32 dw2){
  CASE *c=(CASE *)user;(void)msg;(void)dw1;(void)dw2;
  InterlockedIncrement(&c->calls);record(c->id,6,timer);SetEvent(c->entered);
  if(c->blocked){record(c->id,7,0);EnterCriticalSection(&c->cs);record(c->id,8,0);LeaveCriticalSection(&c->cs);}
  record(c->id,9,timer);SetEvent(c->done);
}
static void run(CASE *c,U32 id){
  HANDLE h=0;U32 tid,timer,w,hr;
  c->id=id;c->blocked=id;c->entered=CreateEventA(0,1,0,0);
  c->done=CreateEventA(0,1,0,0);c->owned=CreateEventA(0,1,0,0);
  c->release=CreateEventA(0,1,0,0);
  if(!c->entered||!c->done||!c->owned||!c->release){record(id,99,GetLastError());report(0,11);}
  InitializeCriticalSection(&c->cs);record(id,1,1); /* Flags exactly TIME_PERIODIC=1. */
  if(c->blocked){h=CreateThread(0,0,holder,c,0,&tid);if(!h){record(id,99,GetLastError());report(0,11);}
    w=WaitForSingleObject(c->owned,3000);if(w){record(id,99,w);report(0,11);}}
  timer=timeSetEvent(100,0,callback,(U32)c,1);record(id,10,timer);
  if(!timer){SetEvent(c->release);record(id,99,0);report(0,11);}
  w=WaitForSingleObject(c->entered,3000);record(id,11,w);
  /* The helper owns and releases its own CS; main never steals ownership.
   * Its 250ms delay allows either kill ordering to be observed without
   * depending on kill returning in order to unblock the callback. */
  SetEvent(c->release);record(id,12,timer);hr=timeKillEvent(timer);record(id,13,hr);
  w=WaitForSingleObject(c->done,3000);record(id,14,w);
  if(w||hr){record(id,99,w?w:hr);report(0,11);}
  if(h){w=WaitForSingleObject(h,3000);record(id,15,w);if(w)report(0,11);CloseHandle(h);}
  /* Leave callback resources alive until process exit, even if an unflagged
   * native timer starts a callback after cancellation. No inferred quiescence. */
  Sleep(300);record(id,16,(U32)c->calls);
}
void WinMainCRTStartup(void){
  HANDLE h;U32 tid;
  out=CreateFileA("MMREF.TXT",0x40000000,1,0,1,0x80,0);
  if(out==(HANDLE)-1)ExitProcess(10);
  h=CreateThread(0,0,watchdog,0,0,&tid);if(!h){record(0,99,GetLastError());report(0,11);}
  CloseHandle(h);run(&cases[0],0);run(&cases[1],1);report(0,0);
}
