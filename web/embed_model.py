"""Embed crystal.glb and crystal_planes.json into index.html (between their script tags)."""
import base64, re, os
here = os.path.dirname(os.path.abspath(__file__))
p = os.path.join(here, "index.html")
s = open(p).read()
glb = base64.b64encode(open(os.path.join(here, "crystal.glb"), "rb").read()).decode()
planes = open(os.path.join(here, "crystal_planes.json")).read()
s = re.sub(r'(<script type="application/octet-stream" id="crystal-glb">).*?(</script>)', lambda m: m[1] + glb + m[2], s, flags=re.S)
s = re.sub(r'(<script type="application/json" id="crystal-planes">).*?(</script>)', lambda m: m[1] + planes + m[2], s, flags=re.S)
open(p, "w").write(s)
print("embedded", len(glb), "b64 chars,", planes.count("[") - 1, "planes")
