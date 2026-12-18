/* Own guest input for a REAL Windows DirectDraw4 reference, not a Wine oracle.
 * Build instructions: docs/re-notes/dk2-surface4-reference-20261218.md.
 * No CRT/SDK dependency; 32-bit ABI assertions below are mandatory.
 * Interface/layout constants checked against Microsoft's win32metadata ddraw.h.
 */
typedef unsigned char U8;
typedef unsigned short U16;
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
API HANDLE W LoadLibraryA(const char *);
API void *W GetProcAddress(HANDLE,const char *);
API U32 W GetModuleFileNameA(HANDLE,char *,U32);
API HANDLE W CreateWindowExA(U32,const char *,const char *,U32,I32,I32,I32,I32,HANDLE,HANDLE,HANDLE,void *);
API I32 W DestroyWindow(HANDLE);
typedef struct {U32 a;U16 b,c;U8 d[8];} GUID;
typedef struct {I32 left,top,right,bottom;} RECT;
typedef struct {U32 size,flags,fourcc,bits,r,g,b,a;} PIXEL;
typedef struct {
  U32 size,flags,height,width; I32 pitch;
  U32 back,mip,alpha,reserved; void *pixels;
  U32 keys[8]; PIXEL pf; U32 caps[4],stage;
} DESC;
typedef struct {void **v;} OBJ;
typedef I32(W *QI)(OBJ *,const GUID *,OBJ **);
typedef U32(W *RELEASE)(OBJ *);
typedef I32(W *CREATE)(OBJ *,DESC *,OBJ **,void *);
typedef I32(W *GETDESC)(OBJ *,DESC *);
typedef I32(W *COOP)(OBJ *,HANDLE,U32);
typedef I32(W *LOCK)(OBJ *,RECT *,DESC *,U32,HANDLE);
typedef I32(W *UNLOCK)(OBJ *,RECT *);
typedef I32(W *BLT)(OBJ *,U32,U32,OBJ *,RECT *,U32);
typedef char assert32[sizeof(void *)==4 && sizeof(U32)==4 ? 1:-1];
typedef char assertdesc[sizeof(DESC)==124 ? 1:-1];
typedef char assertpf[__builtin_offsetof(DESC,pf)==72 ? 1:-1];
typedef char assertcaps[__builtin_offsetof(DESC,caps)==104 ? 1:-1];
typedef char assertpixels[__builtin_offsetof(DESC,pixels)==36 ? 1:-1];
static const GUID draw4={0x9c59509a,0x39bd,0x11d1,{0x8c,0x4a,0,0xc0,0x4f,0xd9,0x30,0xc5}};
static const GUID surf4={0x0b2b8630,0xad35,0x11d0,{0x8e,0xa6,0,0x60,0x97,0x97,0xea,0x5b}};
static HANDLE out;
static U32 ioError;
static char modulePath[260];
static U32 versionData[4096];
static void zero(void *p,U32 n){volatile U8 *q=p;while(n--)*q++=0;}
static void emit(const char *s){U32 n=0,w=0;while(s[n])n++;if(!WriteFile(out,s,n,&w,0)||w!=n)ioError=1;}
static void hex(U32 n){char b[9];U32 i;for(i=0;i<8;i++)b[i]="0123456789abcdef"[(n>>(28-i*4))&15];b[8]=0;emit(b);}
static void field(const char *s,U32 n){emit(s);hex(n);}
static void endline(void){emit("\r\n");if(!FlushFileBuffers(out))ioError=1;}
static void release(OBJ *o){if(o)((RELEASE)o->v[2])(o);}
static I32 lock(OBJ *o,RECT *r,DESC *d){zero(d,sizeof(*d));d->size=sizeof(*d);return ((LOCK)o->v[25])(o,r,d,1,0);}
static I32 unlock(OBJ *o,RECT *r){return ((UNLOCK)o->v[32])(o,r);}
static int usable(DESC *d,U32 width,U32 height){
  return d->size==124 && d->pixels && d->pf.bits==16 &&
    d->pf.r==0xf800 && d->pf.g==0x7e0 && d->pf.b==0x1f &&
    d->pitch>=((I32)width*2) && d->pitch<=1048576 && height<=128;
}
static U16 pattern(U32 x,U32 y){return (U16)(0x4001^((x+1)*67)^((y+1)*251));}
static int fill(OBJ *o){
  DESC d;U32 x,y;I32 h=lock(o,0,&d);field(" initLock=",h);
  if(h<0)return 0;
  if(!usable(&d,128,128)){emit(" initLayout=UNSUPPORTED");unlock(o,0);return 0;}
  for(y=0;y<128;y++)for(x=0;x<128;x++)((U16 *)((U8 *)d.pixels+y*d.pitch))[x]=0;
  h=unlock(o,0);field(" initUnlock=",h);return h>=0;
}
static OBJ *surface(OBJ *dd,U32 caps,const char *label){
  DESC d;OBJ *o=0,*q=0;I32 h;zero(&d,sizeof(d));d.size=sizeof(d);
  d.flags=0x1007;d.width=d.height=128;d.caps[0]=caps;
  d.pf.size=32;d.pf.flags=0x40;d.pf.bits=16;d.pf.r=0xf800;d.pf.g=0x7e0;d.pf.b=0x1f;
  emit(label);h=((CREATE)dd->v[6])(dd,&d,&o,0);field(" create=",h);
  if(h<0||!o)return 0;
  h=((QI)o->v[0])(o,&surf4,&q);field(" qiSurface4=",h);release(o);
  if(h<0||!q)return 0;
  zero(&d,sizeof(d));d.size=sizeof(d);h=((GETDESC)q->v[22])(q,&d);
  field(" getDesc=",h);
  if(h>=0){field(" actualCaps=",d.caps[0]);field(" actualCaps2=",d.caps[1]);
    field(" bits=",d.pf.bits);field(" rMask=",d.pf.r);field(" gMask=",d.pf.g);field(" bMask=",d.pf.b);}
  return q;
}
static void pixels(OBJ *o,U32 kind){
  DESC d;U32 x,y,bad=0,nonzero=0,sum=2166136261u;I32 h=lock(o,0,&d);
  field(" readLock=",h);if(h<0)return;
  if(usable(&d,128,128)){
    for(y=0;y<128;y++)for(x=0;x<128;x++){
      U16 v=((U16 *)((U8 *)d.pixels+y*d.pitch))[x];
      int partial=kind==3||kind==4;
      U16 expected=partial?(x>=16&&x<48&&y>=16&&y<48?pattern(x-16,y-16):0):pattern(x,y);
      if(v!=expected)bad++;if(v)nonzero++;sum=(sum^(v&255))*16777619u;sum=(sum^(v>>8))*16777619u;
    }
    field(" mismatch=",bad);field(" nonzero=",nonzero);field(" fnv32=",sum);
  }else emit(" readLayout=UNSUPPORTED");
  field(" readUnlock=",unlock(o,0));
}
/* kind0 NULL/NULL; 1 full/NULL; 2 full/same; 3 partial/NULL;
 * 4 partial/same; 5 full/equal-values-different-pointer. Fresh surfaces each. */
static void run(OBJ *dd,U32 kind,U32 destCaps){
  RECT r={0,0,128,128},copy;RECT *lr,*ur;DESC d;
  OBJ *src=0,*dst=0;U32 x,y,n;I32 h,uh;int srcHeld=0;
  emit("CASE");field(" kind=",kind);field(" destCaps=",destCaps);endline();
  emit("SOURCE");src=surface(dd,0x1800,"");if(src&&!fill(src)){release(src);src=0;}endline();
  emit("DEST");dst=surface(dd,destCaps,"");if(dst&&!fill(dst)){release(dst);dst=0;}endline();
  if(!src||!dst){emit("SKIP create-or-init-unavailable");endline();goto done;}
  if(kind==3||kind==4){r.left=r.top=16;r.right=r.bottom=48;}
  copy=r;lr=kind==0?0:&r;ur=(kind==0||kind==1||kind==3)?0:(kind==5?&copy:&r);
  emit("TEST");field(" lockRectNull=",lr==0);field(" unlockRectNull=",ur==0);
  h=lock(src,lr,&d);field(" lock=",h);field(" pitch=",d.pitch);field(" descSize=",d.size);
  if(h<0){endline();goto done;}srcHeld=1;n=(kind==3||kind==4)?32:128;
  if(!usable(&d,n,n)){emit(" writeLayout=UNSUPPORTED");endline();goto done;}
  for(y=0;y<n;y++)for(x=0;x<n;x++)((U16 *)((U8 *)d.pixels+y*d.pitch))[x]=pattern(x,y);
  /* Do not insert another DirectDraw operation between this Unlock and BltFast. */
  uh=unlock(src,ur);if(uh>=0)srcHeld=0;
  h=((BLT)dst->v[7])(dst,0,0,src,0,0x10);
  field(" unlock=",uh);field(" bltFastWait=",h);endline();
  emit("DEST_PIXELS");pixels(dst,kind);endline();
  if(srcHeld){emit("CLEANUP");h=unlock(src,lr);field(" matchingUnlock=",h);endline();srcHeld=h<0;}
done:
  if(srcHeld){emit("CLEANUP");field(" matchingUnlock=",unlock(src,lr));endline();}
  release(dst);release(src);emit("CASE_END");endline();
}
static void version(HANDLE dd){
  HANDLE v;U32 n,dummy=0,len=0;void *p=0;
  U32(W *size)(const char *,U32 *);I32(W *info)(const char *,U32,U32,void *);
  I32(W *query)(const void *,const char *,void **,U32 *);
  n=GetModuleFileNameA(dd,modulePath,sizeof(modulePath));emit("DDRAW_PATH ");
  if(n>0&&n<sizeof(modulePath))emit(modulePath);else emit("UNKNOWN");endline();
  v=LoadLibraryA("VERSION.DLL");if(!v)return;
  size=(void *)GetProcAddress(v,"GetFileVersionInfoSizeA");
  info=(void *)GetProcAddress(v,"GetFileVersionInfoA");query=(void *)GetProcAddress(v,"VerQueryValueA");
  if(!size||!info||!query||!n||n>=sizeof(modulePath))return;
  n=size(modulePath,&dummy);emit("DDRAW_VERSION");field(" infoSize=",n);
  if(n&&n<=sizeof(versionData)&&info(modulePath,0,n,versionData)&&query(versionData,"\\",&p,&len)&&len>=52&&((U32 *)p)[0]==0xfeef04bd){
    field(" fileMS=",((U32 *)p)[2]);field(" fileLS=",((U32 *)p)[3]);
    field(" productMS=",((U32 *)p)[4]);field(" productLS=",((U32 *)p)[5]);
  }else emit(" unavailable=1");endline();
}
void WinMainCRTStartup(void){
  HANDLE dd,hwnd;OBJ *base=0,*dd4=0;I32 h;U32 i;
  I32(W *create)(void *,OBJ **,void *);
  out=CreateFileA("DD4REF.TXT",0x40000000,1,0,1,0x80,0);
  if(out==(HANDLE)-1)ExitProcess(10); /* CREATE_NEW: never overwrite prior evidence. */
  emit("DD4REF_BEGIN schema=1");field(" osVersionRaw=",GetVersion());endline();
  dd=LoadLibraryA("DDRAW.DLL");if(!dd){field(" ERROR_load=",GetLastError());endline();goto failure;}
  version(dd);create=(void *)GetProcAddress(dd,"DirectDrawCreate");if(!create){emit("ERROR_no_DirectDrawCreate");endline();goto failure;}
  h=create(0,&base,0);emit("DIRECTDRAW");field(" create=",h);endline();if(h<0||!base)goto failure;
  h=((QI)base->v[0])(base,&draw4,&dd4);release(base);base=0;emit("DIRECTDRAW4");field(" query=",h);endline();if(h<0||!dd4)goto failure;
  hwnd=CreateWindowExA(0,"STATIC","Surface4 reference",0x00cf0000,40,40,320,200,0,0,0,0);
  if(!hwnd){field(" ERROR_window=",GetLastError());endline();goto failure;}
  h=((COOP)dd4->v[20])(dd4,hwnd,8);emit("COOPERATIVE_NORMAL");field(" hr=",h);endline();
  if(h>=0)for(i=0;i<6;i++){run(dd4,i,0x5000);run(dd4,i,0x1800);}
  DestroyWindow(hwnd);release(dd4);dd4=0;
  if(h<0)goto failure;
  emit("DD4REF_END");endline();CloseHandle(out);ExitProcess(ioError?12:0);
failure:
  release(dd4);release(base);emit("DD4REF_INCOMPLETE");endline();CloseHandle(out);ExitProcess(11);
}
