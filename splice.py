# Puts the feature files into template.html between their markers (run after editing them, then build.py).
import re
t=open('template.html').read()
PARTS=[('features.css',r'/\* >>> FEATURES CSS \*/',r'/\* <<< FEATURES CSS \*/','css'),
       ('features2.css',r'/\* >>> FEATURES2 CSS \*/',r'/\* <<< FEATURES2 CSS \*/','css'),
       ('features.js',r'/\* >>> FEATURES:',r'/\* <<< FEATURES \*/','js'),
       ('features2.js',r'/\* >>> FEATURES2:',r'/\* <<< FEATURES2 \*/','js')]
for f,a,b,kind in PARTS:
    src=open(f).read().strip()
    rx=re.compile(a+r'.*?'+b,re.S)
    if rx.search(t): t=rx.sub(lambda m:src,t)
    elif kind=='css': i=t.index('</style>'); t=t[:i]+src+'\n'+t[i:]
    else:
        end='})();\n</script>\n</body>'; assert t.count(end)==1; t=t.replace(end,src+'\n'+end)
open('template.html','w').write(t)
print('spliced',[p[0] for p in PARTS])
