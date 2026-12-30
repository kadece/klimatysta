import numpy as np
from extremes import monthly_records

h=np.full((1,2,366*24),5.0)
h[:,:,59*24+12]=30
h[:,:,60*24:61*24]=-10
h[0,0,9]=40
h[0,1,10]=40
h[:,:,21:30]=18
h[:,:,0:6]=19
evening=np.full((1,2,3),-2.0)
r=monthly_records(2000,h,evening,[0],[0],np.array([[.5,.5]]))
assert r.shape==(2,20,9)
assert r[0,0].tolist()==[400,1,50,1,180,2,1,0,0]
assert r[1,0,0]==225
assert r[0,1,1]==29 and r[0,1,6]==1
assert r[0,2,7:].tolist()==[1,1]
h[:,:,-1]=44
r=monthly_records(2000,h,evening,[0],[0],np.array([[.5,.5]]))
assert r[0,11,0]==440 and r[0,19,0]==50
print("Sprawdzono noc, progi, rok przestępny, średnią regionalną i niepełny grudzień")
