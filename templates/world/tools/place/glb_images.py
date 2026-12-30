"""Read or replace the embedded images of a .glb (no other change to the file).

  python3 glb_images.py list <file.glb>
  python3 glb_images.py get  <file.glb> <image index> <out file>
  python3 glb_images.py put  <file.glb> <out.glb> <image index>=<image file> [...]
"""
import json
import struct
import sys


def read(path):
    b = open(path, "rb").read()
    assert b[:4] == b"glTF", "not a glb"
    off = 12
    chunks = []
    while off < len(b):
        ln, kind = struct.unpack("<II", b[off:off + 8])
        chunks.append((kind, b[off + 8:off + 8 + ln]))
        off += 8 + ln
    return json.loads(chunks[0][1]), (chunks[1][1] if len(chunks) > 1 else b"")


def view(j, binc, k):
    bv = j["bufferViews"][k]
    o = bv.get("byteOffset", 0)
    return binc[o:o + bv["byteLength"]]


def write(path, j, binc, replace):
    """replace: {bufferView index: new bytes}. Every view is laid out again in order, 4-byte aligned."""
    out = bytearray()
    for k, bv in enumerate(j["bufferViews"]):
        data = replace.get(k, view(j, binc, k))
        while len(out) % 4:
            out.append(0)
        bv["byteOffset"] = len(out)
        bv["byteLength"] = len(data)
        out += data
    while len(out) % 4:
        out.append(0)
    j["buffers"][0]["byteLength"] = len(out)
    js = json.dumps(j, separators=(",", ":")).encode()
    js += b" " * ((4 - len(js) % 4) % 4)
    total = 12 + 8 + len(js) + 8 + len(out)
    with open(path, "wb") as f:
        f.write(struct.pack("<III", 0x46546C67, 2, total))
        f.write(struct.pack("<II", len(js), 0x4E4F534A)); f.write(js)
        f.write(struct.pack("<II", len(out), 0x004E4942)); f.write(bytes(out))


if __name__ == "__main__":
    cmd, path = sys.argv[1], sys.argv[2]
    j, binc = read(path)
    if cmd == "list":
        for i, im in enumerate(j.get("images", [])):
            print(i, im.get("name"), im.get("mimeType"), j["bufferViews"][im["bufferView"]]["byteLength"])
    elif cmd == "get":
        open(sys.argv[4], "wb").write(view(j, binc, j["images"][int(sys.argv[3])]["bufferView"]))
    elif cmd == "put":
        rep = {}
        for arg in sys.argv[4:]:
            i, f = arg.split("=", 1)
            rep[j["images"][int(i)]["bufferView"]] = open(f, "rb").read()
        write(sys.argv[3], j, binc, rep)
        print("wrote", sys.argv[3])
