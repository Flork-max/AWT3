/* global io */
const $ = (id) => document.getElementById(id);
const API = '/api/v1';
let tokens = null;
let socket = null;
const openTickets = new Set();

function log(msg, cls) {
  const line = document.createElement('div');
  if (cls) line.className = cls;
  line.textContent = `${new Date().toLocaleTimeString()}  ${msg}`;
  $('log').appendChild(line);
  $('log').scrollTop = $('log').scrollHeight;
}
const setStatus = (text, ok) => {
  $('status').textContent = text;
  $('status').className = ok ? 'ok' : 'bad';
};
const renderOpen = () => ($('openList').textContent = openTickets.size ? [...openTickets].join(', ') : '-');

async function api(path, method = 'GET', body) {
  const res = await fetch(API + path, {
    method,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokens.accessToken}` },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, body: await res.json().catch(() => null) };
}

// Called by Socket.IO on EVERY (re)connect attempt: refreshes the access token when it is close to expiry.
async function authCallback(cb) {
  try {
    const exp = JSON.parse(atob(tokens.accessToken.split('.')[1])).exp * 1000;
    if (exp - Date.now() < 30000) {
      const r = await fetch(`${API}/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken: tokens.refreshToken }),
      });
      if (r.ok) tokens = await r.json();
      else log('refresh failed, please login again', 'bad');
    }
  } catch (e) { log('auth callback error: ' + e.message, 'bad'); }
  cb({ token: tokens.accessToken });
}

function wire(s) {
  s.on('connect', () => {
    setStatus(`connected (${s.id})`, true);
    log(`CONNECTED as socket ${s.id}`, 'ok');
    // Resume: rejoin the rooms of open tickets and get a fresh snapshot - no page refresh needed.
    s.emit('session:resume', { ticketIds: [...openTickets] }, (ack) => {
      if (!ack.ok) return log('resume failed: ' + JSON.stringify(ack.error), 'bad');
      $('rooms').textContent = ack.rooms.join(' | ');
      $('agents').textContent = ack.agentsOnline ? ack.agentsOnline.map((a) => a.name).join(', ') || 'none' : '(customers do not see presence)';
      log(`SNAPSHOT via ack: ${ack.tickets.length} tickets, stats ${JSON.stringify(ack.stats)}, ${ack.openTickets.length} open ticket(s) rejoined`, 'ok');
    });
  });
  s.on('disconnect', (reason) => { setStatus('disconnected: ' + reason, false); log('DISCONNECTED: ' + reason, 'bad'); });
  s.on('connect_error', (e) => { setStatus('refused', false); log('CONNECT ERROR: ' + e.message, 'bad'); });
  s.on('presence:update', (d) => { $('agents').textContent = d.agents.map((a) => a.name).join(', ') || 'none'; log('presence:update -> ' + d.agents.map((a) => a.name).join(', ')); });
  for (const ev of ['ticket:created', 'ticket:updated', 'ticket:deleted', 'comment:added', 'ticket:typing', 'auth:expired']) {
    s.on(ev, (d) => log(`${ev}  ${JSON.stringify(d)}`));
  }
}

$('btnLogin').onclick = async () => {
  const r = await fetch(`${API}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: $('email').value, password: $('password').value }),
  });
  const data = await r.json();
  if (!r.ok) return log(`login failed ${r.status}: ${data.error?.message}`, 'bad');
  tokens = data;
  log(`logged in as ${data.user.email} (${data.user.role})`, 'ok');
  if (socket) socket.close();
  socket = io({ auth: authCallback });
  wire(socket);
};
$('btnDisconnect').onclick = () => socket && socket.disconnect();

$('btnCreate').onclick = async () => {
  const r = await api('/tickets', 'POST', { title: $('title').value || 'Ticket from socket-test page', description: 'created from the test page', priority: 'medium' });
  log(`POST /tickets -> ${r.status}`);
  if (r.status === 201) $('ticketId').value = r.body.id;
};
$('btnJoin').onclick = () => socket.emit('ticket:join', { ticketId: $('ticketId').value }, (ack) => {
  if (ack.ok) { openTickets.add($('ticketId').value); renderOpen(); }
  log(`ticket:join ack -> ${ack.ok ? `ok (${ack.comments.length} comments)` : JSON.stringify(ack.error)}`, ack.ok ? 'ok' : 'bad');
});
$('btnLeave').onclick = () => { openTickets.delete($('ticketId').value); renderOpen(); socket.emit('ticket:leave', { ticketId: $('ticketId').value }, () => log('left ticket room')); };

let typingTimer;
$('typing').oninput = () => {
  if (!socket || !$('ticketId').value) return;
  socket.emit('ticket:typing', { ticketId: $('ticketId').value, isTyping: true });
  clearTimeout(typingTimer);
  typingTimer = setTimeout(() => socket.emit('ticket:typing', { ticketId: $('ticketId').value, isTyping: false }), 1500);
};
