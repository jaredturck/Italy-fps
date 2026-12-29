"""Write original MIDI scores for arranging and rendering in GarageBand."""
from pathlib import Path
import random
import struct

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "assets" / "audio"
OUT.mkdir(parents=True, exist_ok=True)
PPQ = 480
rng = random.Random(29)

def vlq(n):
    n = max(0, int(n))
    result = [n & 127]
    while n >> 7:
        n >>= 7
        result.insert(0, (n & 127) | 128)
    return bytes(result)

def chunk(kind, data):
    return kind + struct.pack(">I", len(data)) + data

def meta(kind, data):
    return bytes([255, kind]) + vlq(len(data)) + data

def track(name, events, end):
    events = [(0, -3, meta(3, name.encode()))] + events
    events.sort(key=lambda e: (e[0], e[1]))
    data = bytearray()
    previous = 0
    for tick, _, message in events:
        data += vlq(tick - previous) + message
        previous = tick
    data += vlq(max(0, end - previous)) + meta(47, b"")
    return chunk(b"MTrk", data)

def note(events, channel, beat, pitch, duration, velocity):
    start = round(beat * PPQ)
    stop = round((beat + duration) * PPQ)
    events.append((start, 1, bytes([0x90 | channel, pitch, max(1, min(127, int(velocity)))])))
    events.append((stop, 0, bytes([0x80 | channel, pitch, 0])))

def save(path, tempo, tracks, beats):
    tempo_track = [(0, -2, meta(81, round(60000000 / tempo).to_bytes(3, "big"))),
                   (0, -1, meta(88, bytes([4, 2, 24, 8])))]
    end = round(beats * PPQ)
    parts = [track("Tempo", tempo_track, end)]
    parts += [track(name, events, end) for name, events in tracks]
    path.write_bytes(chunk(b"MThd", struct.pack(">HHH", 1, len(parts), PPQ)) + b"".join(parts))

# D minor with a warm Mediterranean / stealth-game feel.
voicings = {
    "Dm9": [53, 57, 60, 64], "Bbmaj7": [53, 57, 58, 62],
    "Gm9": [53, 57, 58, 62], "A7": [55, 57, 61, 64],
    "Fmaj7": [53, 57, 60, 64], "Cadd9": [52, 55, 60, 62],
    "Ebmaj7": [51, 55, 58, 62],
}
roots = {"Dm9": 38, "Bbmaj7": 34, "Gm9": 31, "A7": 33, "Fmaj7": 41, "Cadd9": 36, "Ebmaj7": 39}
intro = ["Dm9", "Bbmaj7", "Gm9", "A7"]
groove = ["Dm9", "Bbmaj7", "Gm9", "A7", "Dm9", "Fmaj7", "Bbmaj7", "A7"]
lift = ["Fmaj7", "Cadd9", "Dm9", "Bbmaj7", "Gm9", "Dm9", "Ebmaj7", "A7"]
bars = intro + groove + groove + lift + intro
# Each phrase uses beat offset, pitch, length and velocity.
phrases = [
    [(0.5, 69, .7, 87), (1.5, 65, .4, 77), (2, 64, 1.2, 83), (3.5, 62, .35, 70)],
    [(0, 65, 1.3, 85), (1.75, 69, .45, 77), (2.5, 70, .8, 89), (3.5, 69, .3, 72)],
    [(0.25, 67, .7, 82), (1.25, 62, .6, 73), (2, 65, .7, 83), (3, 69, .8, 86)],
    [(0, 64, .65, 78), (1, 61, .6, 76), (2, 64, .7, 82), (3, 57, .7, 71)],
    [(0.5, 69, .7, 88), (1.5, 72, .4, 82), (2, 74, 1.2, 94), (3.5, 72, .35, 76)],
    [(0, 69, 1.2, 86), (1.5, 67, .4, 78), (2, 65, .8, 81), (3, 60, .75, 72)],
    [(0.25, 65, .75, 83), (1.25, 62, .55, 74), (2, 65, .6, 80), (2.75, 69, .8, 88)],
    [(0, 67, .8, 86), (1, 64, .55, 78), (2, 61, .7, 80), (3, 64, .7, 78)],
]
keys, bass, lead, pad, drums = [], [], [], [], []
for bar, chord in enumerate(bars):
    t = bar * 4
    notes = voicings[chord]
    quiet = bar < 4 or bar >= 28
    # Broken electric piano chords with a syncopated answer.
    for offset, duration, strength in ([(0, 1.7, 62), (2.5, 1.1, 53)] if quiet else
                                       [(0, .7, 70), (1.5, .45, 58), (2.5, 1.0, 66)]):
        for j, pitch in enumerate(notes):
            note(keys, 0, t + offset + j * .018, pitch, duration, strength - j * 2)
    root = roots[chord]
    for offset, pitch, length, vel in ([(0, root, 1.8, 72), (2.5, root + 7, .9, 57)] if quiet else
        [(0, root, .8, 89), (1.5, root + 12, .38, 64), (2, root + 7, .7, 74), (3.25, root, .5, 71)]):
        note(bass, 1, t + offset, pitch, length, vel)
    if 4 <= bar < 28:
        for offset, pitch, length, velocity in phrases[(bar - 4) % 8]:
            if 20 <= bar < 28:
                # Bridge melody follows the brighter progression.
                pitch = min((p for p in range(60, 81) if p % 12 in {n % 12 for n in notes}), key=lambda p: abs(p - pitch))
            note(lead, 2, t + offset, pitch, length, velocity)
    elif bar in (1, 2, 29, 30):
        note(lead, 2, t + .5, [65, 62, 65, 62][(1, 2, 29, 30).index(bar)], 2.2, 53)
    for pitch in [root + 12, notes[-1] + 12]:
        note(pad, 3, t + .03, pitch, 3.8, 38 if quiet else 46)
    if not quiet:
        for step in range(8):
            note(drums, 9, t + step * .5, 42, .10, 42 + (step % 2) * 12 + rng.randrange(5))
        for offset in (0, 2, 2.75):
            note(drums, 9, t + offset, 36, .13, 82 if offset == 0 else 65)
        for offset in (1, 3):
            note(drums, 9, t + offset, 37, .14, 65)
    elif bar in (2, 3, 29, 30):
        for offset in (1, 3):
            note(drums, 9, t + offset, 42, .1, 34)
save(OUT / "courtyard-afterlight.mid", 100,
     [("Electric keys", keys), ("Warm bass", bass), ("Melody", lead), ("Atmosphere", pad), ("Percussion", drums)], 128)

# Five isolated effects, with a four-second slot for each export segment.
effects = [[] for _ in range(5)]
for beat, pitch, duration, velocity in [(0.2, 45, .13, 80), (.45, 49, .12, 68), (1.15, 42, .18, 78),
    (2.7, 47, .14, 96), (3.05, 43, .12, 80), (4.2, 50, .12, 86)]:
    note(effects[0], 9, beat, pitch, duration, velocity)
for beat, pitch, duration, velocity in [(8.1, 42, .10, 95), (8.15, 38, .20, 88), (8.4, 45, .45, 68)]:
    note(effects[1], 9, beat, pitch, duration, velocity)
for i in range(6):
    note(effects[2], 9, 16 + i * .7, 36 if i % 2 == 0 else 41, .15, 55 if i % 2 == 0 else 43)
for beat, pitch, duration, velocity in [(24.1, 79, .20, 82), (24.4, 86, .55, 75)]:
    note(effects[3], 0, beat, pitch, duration, velocity)
note(effects[4], 0, 32.1, 60, 1.8, 96)
note(effects[4], 0, 32.5, 67, 1.1, 45)
save(OUT / "game-effects-v2.mid", 120,
     [(name, events) for name, events in zip(["Reload", "Damage", "Footsteps", "Confirm", "Smoke"], effects)], 40)
print("Wrote original scores to", OUT)
