"""Bake four local-space Destroy keys into the rigid debris exports."""
import json
import math
import struct
from pathlib import Path

ASSETS = Path(__file__).resolve().parents[1] / "public" / "assets"
# Seconds, throw in metres, direction of the collapsing chassis, signature part.
PROFILES = {
    "nvidra-argus": (.96, 1.44, -.85, "Arms"),
    "spectre": (.78, 1.63, 1.15, "Top"),
    "titan": (1.18, 1.28, -1.7, "Right"),
    "scout": (.67, 1.35, .45, "Front"),
    "assault": (.83, 1.12, -1.2, "Beam"),
    "support": (.82, 1.24, 2.8, "Pod"),
    "sniper": (.79, 1.42, -.6, "Dish"),
    "engineer": (.87, 1.08, .9, "Hand"),
    "interceptor": (.72, 1.72, -2.6, "Wing"),
    "rocketeer": (.91, 1.57, .15, "Pod"),
    "guardian": (.94, .96, -1.65, "Elbow"),
    "hammer": (1.08, 1.83, 1.45, "Shoulder"),
    "forge": (1.26, 2.15, 3.05, "Gate"),
}


def poses(name, start, vertices, throw, heading, signature):
    x, y, z = start
    part = name.removeprefix("Debris_")
    main = part in ("Chest", "Pelvis", "Base")
    foot = part.startswith(("Ankle", "Foot"))
    feature = part.startswith(signature)
    bearing = math.atan2(x, z) if abs(x) + abs(z) > .1 else heading
    if part == "Pelvis":
        bearing = heading + math.pi
    elif part.startswith("Knee"):
        bearing += .58
    elif part.startswith("Hip"):
        bearing -= .56
    elif part == "Sensor":
        bearing = heading - 1.95
    elif part.startswith("Gate"):
        bearing += .65 if part.endswith("T") else -.65
    dx, dz = math.sin(bearing), math.cos(bearing)
    radius = throw * (.18 if foot else .56 if main else 1.65 if feature else 1.05)
    lift = throw * (.08 if foot else .12 if main else .68 if feature else .37)
    # The long forward assembly needs clearance while rotating past vertical.
    if signature == "Dish" and part == "Front":
        lift += .25
    turn = .24 if foot else 1.1 if main else 2.65 if feature else 1.65
    # Rotate around the centre of the part, not its attachment to the rig.
    cx, cy, cz = [(min(axis) + max(axis)) / 2 for axis in zip(*vertices)]
    radial = dx * cx + dz * cz
    moves, spins = [], []
    for travel, angle in [(0, 0), (.46, turn * .38), (.92, turn), (1, turn)]:
        c, s = math.cos(angle), math.sin(angle)
        shift = radial * (1 - c) - cy * s
        floor = -min(vy * c - (dx * vx + dz * vz) * s for vx, vy, vz in vertices)
        height = y
        if travel == .46:
            height = max(floor, y + cy * (1 - c) + radial * s + lift)
        elif travel > .46:
            height = floor
        distance = radius * travel + shift
        moves.extend([x + dx * distance, height, z + dz * distance])
        spins.extend([dz * math.sin(angle / 2), 0, -dx * math.sin(angle / 2), math.cos(angle / 2)])
    return moves, spins


def bake(path, duration, *profile):
    source = path.read_bytes()
    size = struct.unpack_from("<I", source, 12)[0]
    data = json.loads(source[20:20 + size])
    binary = bytearray(source[28 + size:])
    views, accessors = data["bufferViews"], data["accessors"]
    if data.get("animations"):
        previous, = data["animations"]
        if previous["name"] != "Destroy":
            raise ValueError(f"Unexpected animation in {path}")
        base = previous["extras"]["sourceLengths"]
        del views[base[0]:]
        del accessors[base[1]:]
        del binary[base[2]:]
    clip = {"name": "Destroy", "channels": [], "samplers": [],
            "extras": {"sourceLengths": [len(views), len(accessors), len(binary)]}}

    def append(values, kind, **bounds):
        block = struct.pack(f"<{len(values)}f", *values)
        accessors.append({"bufferView": len(views), "componentType": 5126,
                          "count": 4, "type": kind, **bounds})
        views.append({"buffer": 0, "byteOffset": len(binary), "byteLength": len(block)})
        binary.extend(block)
        return len(accessors) - 1

    times = append([0, duration * .29, duration * .81, duration], "SCALAR", min=[0], max=[duration])
    for index, node in enumerate(data["nodes"]):
        vertices = []
        for primitive in data["meshes"][node["mesh"]]["primitives"]:
            positions = accessors[primitive["attributes"]["POSITION"]]
            view = views[positions["bufferView"]]
            offset = view.get("byteOffset", 0) + positions.get("byteOffset", 0)
            stride = view.get("byteStride", 12)
            vertices.extend(struct.unpack_from("<3f", binary, offset + i * stride) for i in range(positions["count"]))
        moves, spins = poses(node["name"], node["translation"], vertices, *profile)
        for prop, values, kind in [("translation", moves, "VEC3"), ("rotation", spins, "VEC4")]:
            clip["channels"].append({"sampler": len(clip["samplers"]), "target": {"node": index, "path": prop}})
            clip["samplers"].append({"input": times, "output": append(values, kind)})
    data["animations"] = [clip]
    data["buffers"][0]["byteLength"] = len(binary)
    header = json.dumps(data, separators=(",", ":")).encode()
    header += b" " * (-len(header) % 4)
    prefix = struct.pack("<4sIII4s", b"glTF", 2, 28 + len(header) + len(binary), len(header), b"JSON")
    path.write_bytes(prefix + header + struct.pack("<I4s", len(binary), b"BIN\0") + binary)


if __name__ == "__main__":
    for robot, settings in PROFILES.items():
        bake(ASSETS / robot / "wreck.glb", *settings)
