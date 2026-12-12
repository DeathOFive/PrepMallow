from ctypes import *
import sys
lib=CDLL('libLLVM-19.so')
def f(name,res,*types):
 fn=getattr(lib,'LLVM'+name);fn.argtypes=types;fn.restype=res;return fn
p=c_void_p;s=c_char_p;i=c_int
for name in ['TargetInfo','Target','TargetMC','AsmParser','AsmPrinter']:f('InitializeAArch64'+name,None)()
tr=b'aarch64-linux-android'
t=p();err=s()
assert not f('GetTargetFromTriple',i,s,p,p)(tr,byref(t),byref(err))
m=f('ModuleCreateWithName',p,s)(b'pie')
f('SetTarget',None,p,s)(m,tr)
asm=open(sys.argv[1],'rb').read()
f('SetModuleInlineAsm2',None,p,s,c_size_t)(m,asm,len(asm))
tm=f('CreateTargetMachine',p,p,s,s,s,i,i,i)(t,tr,b'generic',b'+neon',2,2,0)
assert not f('TargetMachineEmitToFile',i,p,p,s,i,p)(tm,m,b'build/pie.o',1,byref(err)),err.value
