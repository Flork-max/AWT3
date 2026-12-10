#!/usr/bin/env python3
"""Generates docs/architecture.drawio (open in diagrams.net / Draw.io), plus docs/architecture.svg and .png."""
import html, os, subprocess

OUT = os.path.join(os.path.dirname(__file__), '..', 'docs')
os.makedirs(OUT, exist_ok=True)

# id: (x, y, w, h, title, subtitle lines, fill, stroke)
N = {
  'client': (30, 270, 170, 90, 'Client', ['Postman / curl / browser', 'socket-test.html'], '#dae8fc', '#6c8ebf'),
  'sio':    (300, 60, 220, 90, 'Socket.IO 4.8 server', ['JWT handshake auth', 'rooms tenant:id / ticket:id'], '#fff2cc', '#d6b656'),
  'api':    (300, 260, 220, 120, 'DeskFlow API', ['Node 22 + Express 5', 'routes > controllers >', 'services > models', 'tenant plugin, RBAC, zod'], '#d5e8d4', '#82b366'),
  'redis':  (300, 520, 220, 80, 'Redis 7', ['cache (TTL 60s) + rate limit'], '#f8cecc', '#b85450'),
  'mongo':  (640, 520, 200, 90, 'MongoDB 7', ['every document has tenantId', 'compound indexes'], '#e1d5e7', '#9673a6'),
  'kafka':  (640, 260, 220, 110, 'Apache Kafka 3.9', ['topic ticket.events', '3 partitions, key = ticketId'], '#ffe6cc', '#d79b00'),
  'dlq':    (640, 80, 220, 80, 'Dead-letter topic', ['ticket.events.dlq'], '#ffe6cc', '#d79b00'),
  'notif':  (990, 110, 220, 100, 'notification-service', ['separate process', 'group: notification-service', 'idempotent, 3 retries'], '#d5e8d4', '#82b366'),
  'audit':  (990, 420, 220, 100, 'audit-service', ['separate process', 'group: audit-service', 'stores auditLogs'], '#d5e8d4', '#82b366'),
}
# (source, target, label, bidirectional)
E = [
  ('client', 'api',   'HTTPS / REST + JSON\n/api/v1', True),
  ('client', 'sio',   'WebSocket\n(Socket.IO, JWT)', True),
  ('api',    'sio',   'in-process emit\n(tenant rooms)', False),
  ('api',    'mongo', 'MongoDB wire protocol\n(Mongoose)', True),
  ('api',    'redis', 'RESP over TCP\n(cache, rate limit)', True),
  ('api',    'kafka', 'Kafka protocol (TCP)\nproducer', False),
  ('kafka',  'notif', 'Kafka protocol (TCP)\nconsumer', False),
  ('kafka',  'audit', 'Kafka protocol (TCP)\nconsumer', False),
  ('notif',  'dlq',   'Kafka protocol (TCP)\nproduce on failure', False),
  ('audit',  'mongo', 'MongoDB wire protocol\nauditLogs', False),
  ('notif',  'mongo', 'MongoDB wire protocol\nprocessedEvents (idempotency)', False),
]

def center(k):
    x, y, w, h = N[k][:4]
    return x + w / 2, y + h / 2

def clip(k, other):
    (cx, cy), (ox, oy) = center(k), center(other)
    x, y, w, h = N[k][:4]
    dx, dy = ox - cx, oy - cy
    t = min((w / 2) / abs(dx) if dx else 1e9, (h / 2) / abs(dy) if dy else 1e9)
    return cx + dx * t, cy + dy * t

LABEL_T = {('notif', 'mongo'): 0.72, ('kafka', 'audit'): 0.35, ('kafka', 'notif'): 0.45, ('audit', 'mongo'): 0.5}

# ---------------- draw.io ----------------
cells = ['<mxCell id="0"/>', '<mxCell id="1" parent="0"/>']
for k, (x, y, w, h, t, sub, fill, stroke) in N.items():
    val = html.escape(t + '&#xa;'.replace('&#xa;', '\n') + '\n'.join(sub), quote=True).replace('\n', '&#xa;')
    cells.append(f'<mxCell id="{k}" value="{val}" style="rounded=1;whiteSpace=wrap;html=0;fillColor={fill};strokeColor={stroke};fontStyle=0;fontSize=12;" vertex="1" parent="1"><mxGeometry x="{x}" y="{y}" width="{w}" height="{h}" as="geometry"/></mxCell>')
for i, (s, t, label, bi) in enumerate(E):
    arrows = 'startArrow=classic;startFill=1;' if bi else ''
    lab = html.escape(label, quote=True).replace('\n', '&#xa;')
    cells.append(f'<mxCell id="e{i}" value="{lab}" style="endArrow=classic;endFill=1;{arrows}html=0;fontSize=10;labelBackgroundColor=#ffffff;strokeWidth=1.5;" edge="1" parent="1" source="{s}" target="{t}"><mxGeometry relative="1" as="geometry"/></mxCell>')
xml = ('<mxfile host="app.diagrams.net"><diagram name="DeskFlow architecture" id="deskflow-arch">'
       '<mxGraphModel dx="1400" dy="800" grid="1" gridSize="10" guides="1" tooltips="1" connect="1" arrows="1" fold="1" page="1" pageScale="1" pageWidth="1300" pageHeight="700" math="0" shadow="0"><root>'
       + ''.join(cells) + '</root></mxGraphModel></diagram></mxfile>')
open(os.path.join(OUT, 'architecture.drawio'), 'w').write(xml)

# ---------------- SVG export (same data) ----------------
svg = ['<svg xmlns="http://www.w3.org/2000/svg" width="1260" height="640" viewBox="0 0 1260 640" font-family="Helvetica, Arial, sans-serif">',
       '<defs><marker id="a" markerWidth="10" markerHeight="8" refX="9" refY="4" orient="auto-start-reverse"><path d="M0,0 L10,4 L0,8 z" fill="#333"/></marker></defs>',
       '<rect width="1260" height="640" fill="white"/>',
       '<text x="630" y="28" text-anchor="middle" font-size="18" font-weight="bold">DeskFlow - Architecture (every arrow labelled with its protocol)</text>']
for s, t, label, bi in E:
    (x1, y1), (x2, y2) = clip(s, t), clip(t, s)
    start = ' marker-start="url(#a)"' if bi else ''
    svg.append(f'<line x1="{x1}" y1="{y1}" x2="{x2}" y2="{y2}" stroke="#333" stroke-width="1.5" marker-end="url(#a)"{start}/>')
for k, (x, y, w, h, t, sub, fill, stroke) in N.items():
    svg.append(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="10" fill="{fill}" stroke="{stroke}" stroke-width="2"/>')
    svg.append(f'<text x="{x + w/2}" y="{y + 22}" text-anchor="middle" font-size="14" font-weight="bold">{html.escape(t)}</text>')
    for i, line in enumerate(sub):
        svg.append(f'<text x="{x + w/2}" y="{y + 42 + i*15}" text-anchor="middle" font-size="11">{html.escape(line)}</text>')
for s, t, label, bi in E:
    (x1, y1), (x2, y2) = clip(s, t), clip(t, s)
    f = LABEL_T.get((s, t), 0.5)
    mx, my = x1 + (x2 - x1) * f, y1 + (y2 - y1) * f
    lines = label.split('\n')
    wbox = max(len(l) for l in lines) * 5.6 + 10
    svg.append(f'<rect x="{mx - wbox/2}" y="{my - 8*len(lines) - 2}" width="{wbox}" height="{14*len(lines)+4}" fill="white" opacity="0.92"/>')
    for i, l in enumerate(lines):
        svg.append(f'<text x="{mx}" y="{my - 8*len(lines) + 11 + i*13}" text-anchor="middle" font-size="10" fill="#111">{html.escape(l)}</text>')
svg.append('</svg>')
open(os.path.join(OUT, 'architecture.svg'), 'w').write('\n'.join(svg))
subprocess.run(['rsvg-convert', '-w', '2520', os.path.join(OUT, 'architecture.svg'), '-o', os.path.join(OUT, 'architecture.png')], check=False)
print('written docs/architecture.drawio, .svg, .png')
