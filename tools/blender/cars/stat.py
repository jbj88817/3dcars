import sys, importlib, collections
import kernel as K
from mats import TABLE
import numpy as np
car=importlib.import_module(sys.argv[1]); K.set_quality(float(sys.argv[2]) if len(sys.argv)>2 else 1)
import parts, traceback
log=[]
o=parts.Car.add
def add(self,*ms,bone='body'):
    m=o(self,*ms,bone=bone)
    fr=[f for f in traceback.extract_stack() if f.filename.endswith(sys.argv[1]+'.py')]
    log.append((m.ntris, fr[-1].lineno if fr else 0, bone)); return m
parts.Car.add=add
c=car.build(); w=c.whole()
print('total',w.ntris)
d=collections.Counter()
for n,l,b in log: d[(l)]+=n
src=open(sys.argv[1]+'.py').read().split('\n')
for l,n in d.most_common(16): print(n,l,src[l-1].strip()[:110])
by=collections.Counter()
for m,f in zip(w.mat,w.fs): by[TABLE[m]['name']]+=f-2
print(by.most_common(12))
