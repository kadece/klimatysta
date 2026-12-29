import json
b=json.load(open('borders.json'))
labels=[(139,380),(272,191),(531,361),(81,265),(322,322),(379,493),(431,261),(227,419),(493,473),(529,174),(241,87),(295,445),(406,407),(404,110),(206,267),(92,145)]
paths=[]
for (name,parts),(cx,cy) in zip(b.items(),labels):
 path=''
 for p in parts:
  for ring in p:
   coords=[(round((x-14)*60),round((55-y)*97)) for x,y in ring]
   path+='M'+' '.join(f'{x},{y}' for i,(x,y) in enumerate(coords) if not i or coords[i-1]!=(x,y))+'Z'
 paths.append([cx,cy,path])
open('shapes.mjs','w').write('// Adapted from jusuff/PolandGeoJson (public domain)\nexport const shapes='+json.dumps(paths)+'\n')
