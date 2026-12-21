const sb = supabase.createClient('https://sqpiiurmzjijpossklxu.supabase.co', 'sb_publishable_aP7X6Agpypv6SeDIEZRpKQ_E-GmQggU');
const $ = id => document.getElementById(id);
let me, room, role, pb, chan, timer;
const show = id => ['auth', 'lobby', 'room'].forEach(s => $(s).hidden = s !== id);
const say = (id, t, k) => { $(id).textContent = t; $(id).className = 'msg ' + (k || ''); };
const fmt = s => { s = Math.max(0, Math.floor(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
function human(e) {
  const m = (e && e.message || '').toLowerCase();
  if (m.includes('invalid login')) return 'Неверная почта или пароль.';
  if (m.includes('already registered')) return 'Эта почта уже зарегистрирована. Войдите.';
  if (m.includes('password')) return 'Пароль должен быть не короче 6 символов.';
  return 'Не получилось. Проверьте данные и попробуйте ещё раз.';
}

/* Вход и регистрация */
function tab(up) { $('t-in').className = up ? '' : 'on'; $('t-up').className = up ? 'on' : ''; $('f-in').hidden = up; $('f-up').hidden = !up; say('msg', ''); }
$('t-in').onclick = () => tab(false); $('t-up').onclick = () => tab(true);
$('f-in').onsubmit = async e => {
  e.preventDefault();
  const { error } = await sb.auth.signInWithPassword({ email: $('in-mail').value.trim(), password: $('in-pass').value });
  if (error) say('msg', human(error));
};
$('f-up').onsubmit = async e => {
  e.preventDefault();
  const name = $('up-name').value.trim();
  if (!/^[A-Za-z0-9_]{3,20}$/.test(name)) return say('msg', 'Ник: от 3 до 20 символов, латиница, цифры и «_».');
  const { data: free } = await sb.rpc('username_available', { p_username: name });
  if (free === false) return say('msg', 'Этот ник занят.');
  const { data, error } = await sb.auth.signUp({ email: $('up-mail').value.trim(), password: $('up-pass').value, options: { data: { username: name, display_name: name } } });
  if (error) return say('msg', human(error));
  if (!data.session) say('msg', 'Аккаунт создан. Подтвердите почту и войдите.', 'ok');
};
$('logout').onclick = () => sb.auth.signOut();

async function onSession(s) {
  if (!s) { me = null; drop(); return show('auth'); }
  const { data } = await sb.from('profiles').select('id,username').eq('id', s.user.id).single();
  me = data; $('me').textContent = '@' + me.username;
  if (!room) show('lobby');
}
sb.auth.onAuthStateChange((_e, s) => setTimeout(() => onSession(s), 0));

/* Комнаты */
$('create').onclick = async () => {
  const { data, error } = await sb.rpc('create_room', { p_title: $('new-title').value.trim() || 'Комната', p_mode: 'sync' });
  error ? say('lmsg', 'Не удалось создать комнату.') : enter(data);
};
$('join').onclick = async () => {
  const { data, error } = await sb.rpc('join_room', { p_code: $('join-code').value });
  error ? say('lmsg', 'Комната с таким кодом не найдена.') : enter(data);
};
async function enter(r) {
  room = r; say('lmsg', ''); show('room');
  $('rtitle').textContent = r.title; $('rcode').textContent = 'Код ' + r.invite_code;
  await loadMembers();
  const { data } = await sb.from('playback_states').select('*').eq('room_id', r.id).single();
  pb = data; renderPb();
  chan = sb.channel('room-' + r.id)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'playback_states', filter: 'room_id=eq.' + r.id }, p => { pb = p.new; renderPb(); })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'room_members', filter: 'room_id=eq.' + r.id }, () => loadMembers())
    .subscribe();
  timer = setInterval(renderTime, 500);
}
function drop() {
  if (chan) sb.removeChannel(chan);
  clearInterval(timer); chan = null; room = null; pb = null;
}
$('leave').onclick = async () => { const id = room.id; drop(); await sb.rpc('leave_room', { p_room: id }); show('lobby'); };
$('rcode').onclick = () => navigator.clipboard.writeText(room.invite_code);

async function loadMembers() {
  const { data } = await sb.from('room_members').select('user_id,role,profiles(username)').eq('room_id', room.id).order('joined_at');
  const mine = (data || []).find(m => m.user_id === me.id);
  if (!mine) { drop(); return show('lobby'); }
  role = mine.role; $('ctl').hidden = role === 'listener';
  const names = { host: 'ведущий', controller: 'управляет', listener: 'слушает' };
  const ul = $('mem'); ul.replaceChildren();
  for (const m of data) {
    const li = document.createElement('li'), n = document.createElement('span'), r = document.createElement('small');
    n.textContent = '@' + m.profiles.username; r.textContent = names[m.role]; li.append(n, r);
    if (role === 'host' && m.user_id !== me.id) {
      const b = document.createElement('button'), k = document.createElement('button');
      b.textContent = m.role === 'controller' ? 'Забрать управление' : 'Дать управление'; k.textContent = 'Убрать';
      b.onclick = async () => { await sb.from('room_members').update({ role: m.role === 'controller' ? 'listener' : 'controller' }).eq('room_id', room.id).eq('user_id', m.user_id); };
      k.onclick = async () => { await sb.from('room_members').delete().eq('room_id', room.id).eq('user_id', m.user_id); };
      li.append(b, k);
    }
    ul.append(li);
  }
}

/* Воспроизведение: у всех одно состояние */
const curPos = () => !pb ? 0 : pb.is_playing ? pb.position_seconds + (Date.now() - Date.parse(pb.updated_at)) / 1000 : Number(pb.position_seconds);
function renderTime() { $('time').textContent = fmt(curPos()); }
function renderPb() {
  $('np-title').textContent = pb && pb.track_title || 'Ничего не играет';
  $('np-artist').textContent = pb && pb.artist_name || '';
  $('openl').hidden = !(pb && pb.track_url);
  $('pp').textContent = pb && pb.is_playing ? 'Пауза' : 'Играть';
  renderTime();
}
async function upd(f) {
  if (role === 'listener') return say('rmsg', 'Управлять может только ведущий и те, кому он дал право.');
  const { error } = await sb.from('playback_states').update({ ...f, updated_by: me.id, updated_at: new Date().toISOString() }).eq('room_id', room.id);
  say('rmsg', error ? 'Не удалось обновить.' : '');
}
$('pp').onclick = () => pb && upd({ is_playing: !pb.is_playing, position_seconds: curPos() });
$('back').onclick = () => pb && upd({ position_seconds: Math.max(0, curPos() - 10) });
$('fwd').onclick = () => pb && upd({ position_seconds: curPos() + 10 });
$('openl').onclick = () => window.unison.open(pb.track_url);
$('ctl').onsubmit = e => {
  e.preventDefault();
  const url = $('c-link').value.trim();
  if (url && !/^https:\/\/music\.yandex\.[a-z]+\//.test(url)) return say('rmsg', 'Вставьте ссылку с music.yandex.ru.');
  upd({ track_url: url || null, track_title: $('c-title').value.trim() || null, artist_name: $('c-artist').value.trim() || null, position_seconds: 0, is_playing: true });
};
