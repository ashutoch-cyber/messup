# Puts features.css / features.js into template.html between their markers (run after editing them).
import re
t=open('template.html').read()
css=open('features.css').read().strip()
js=open('features.js').read().strip()
if '/* >>> FEATURES CSS */' in t:
    t=re.sub(r'/\* >>> FEATURES CSS \*/.*?/\* <<< FEATURES CSS \*/',lambda m:css,t,flags=re.S)
else:
    i=t.index('</style>'); t=t[:i]+css+'\n'+t[i:]
if '/* >>> FEATURES:' in t:
    t=re.sub(r'/\* >>> FEATURES:.*?/\* <<< FEATURES \*/',lambda m:js,t,flags=re.S)
else:
    end='})();\n</script>\n</body>'
    assert t.count(end)==1
    t=t.replace(end,js+'\n'+end)
open('template.html','w').write(t)
print('spliced', len(css), len(js))
