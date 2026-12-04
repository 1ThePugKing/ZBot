import crypto from 'node:crypto';

const SESSION_TTL = 7 * 24 * 60 * 60 * 1000;
const STATE_TTL = 10 * 60 * 1000;

const page = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>PrestoGPT Dashboard</title>
<style>
:root{color-scheme:dark;--bg:#090d16;--panel:#111827;--line:#202c40;--muted:#91a0b7;--blue:#5795ff;--white:#edf3ff}
*{box-sizing:border-box}body{margin:0;background:radial-gradient(ellipse at 15% 0%,#172b4b 0,transparent 38%),var(--bg);color:var(--white);font:15px Inter,ui-sans-serif,system-ui,-apple-system,Segoe UI,sans-serif;min-height:100vh}
header{height:76px;border-bottom:1px solid var(--line);display:flex;align-items:center;justify-content:space-between;padding:0 clamp(20px,6vw,80px);background:#090d16c9}
.brand{display:flex;align-items:center;gap:12px;font-weight:750;letter-spacing:.2px}.mark{width:36px;height:36px;border-radius:11px;background:linear-gradient(135deg,#78b4ff,#3866db);display:grid;place-items:center;color:#07101f;font-weight:900}
main{max-width:1120px;margin:0 auto;padding:70px 24px}.eyebrow{color:#79aaff;text-transform:uppercase;letter-spacing:2px;font-size:11px;font-weight:800}
h1{font-size:clamp(32px,5vw,48px);letter-spacing:-1.7px;margin:12px 0}p{color:var(--muted);line-height:1.65}.intro{max-width:620px;margin-bottom:38px}
.panel{background:linear-gradient(145deg,#141f32,#101725);border:1px solid var(--line);border-radius:20px;padding:28px;box-shadow:0 24px 80px #0005}
button,.login{border:0;border-radius:10px;background:var(--blue);color:#07101f;font-weight:750;padding:13px 19px;text-decoration:none;cursor:pointer;display:inline-flex;align-items:center;justify-content:center}
button:hover,.login:hover{filter:brightness(1.1)}.topline{display:flex;justify-content:space-between;align-items:center;gap:20px;margin-bottom:22px}.topline h2{margin:0;font-size:20px}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(245px,1fr));gap:14px}
.server{background:#0c1422;border:1px solid var(--line);border-radius:14px;padding:18px;display:flex;align-items:center;gap:14px;min-height:84px}
.avatar{width:46px;height:46px;border-radius:14px;background:#263957;display:grid;place-items:center;font-size:19px;font-weight:800;flex:none;overflow:hidden}.avatar img{width:100%;height:100%;object-fit:cover}
.server strong{display:block;overflow-wrap:anywhere}.server small{display:block;color:var(--muted);margin-top:5px}
.empty{padding:30px;text-align:center;border:1px dashed #34445d;border-radius:14px;color:var(--muted)}
#status{color:var(--muted);font-size:13px}.hidden{display:none!important}.user{display:flex;align-items:center;gap:10px;color:var(--muted);font-size:13px}.user img{width:30px;height:30px;border-radius:50%}
@media(max-width:600px){main{padding:46px 17px}.panel{padding:19px}.topline{align-items:flex-start;flex-direction:column}header{padding:0 18px}}
</style>
</head>
<body>
<header><div class="brand"><div class="mark">P</div>PrestoGPT <span style="color:#8293ad;font-weight:500">/ Dashboard</span></div><div id="account" class="user hidden"></div></header>
<main><div class="eyebrow">Control center</div><h1>Your servers. One place.</h1><p class="intro">Manage your PrestoGPT setup from a clean, central dashboard. Sign in with Discord to see the servers where you have administrator access and where PrestoGPT is already installed.</p>
<section class="panel"><div class="topline"><div><h2 id="heading">Welcome to PrestoGPT</h2><p id="subheading" style="margin:6px 0 0">Connect your Discord account to get started.</p></div><a id="login" class="login" href="/auth/discord">Continue with Discord</a><button id="logout" class="hidden">Sign out</button></div><div id="status">Your Discord account is not connected.</div><div id="servers" class="grid" style="margin-top:18px"></div></section>
</main>
<script>
const $=id=>document.getElementById(id);
function avatarUrl(g){return g.icon?'https://cdn.discordapp.com/icons/'+g.id+'/'+g.icon+'.png?size=96':null}
function userUrl(u){return u.avatar?'https://cdn.discordapp.com/avatars/'+u.id+'/'+u.avatar+'.png?size=64':null}
async function load(){
 try{
  const response=await fetch('/api/dashboard/me',{credentials:'same-origin'});
  if(response.status===401)return;
  if(!response.ok)throw new Error('Could not load dashboard data.');
  const data=await response.json();
  $('login').classList.add('hidden');$('logout').classList.remove('hidden');
  $('heading').textContent='Welcome back, '+data.user.username;
  $('subheading').textContent='Choose a server to manage.';
  $('status').textContent=data.servers.length+' server'+(data.servers.length===1?'':'s')+' available';
  $('account').classList.remove('hidden');
  const pic=userUrl(data.user);$('account').textContent=data.user.username;
  if(pic){const img=document.createElement('img');img.src=pic;img.alt='';$('account').prepend(img)}
  const list=$('servers');list.replaceChildren();
  if(!data.servers.length){const empty=document.createElement('div');empty.className='empty';empty.textContent='No eligible servers found. Make sure PrestoGPT is in your server and your Discord account has Manage Server or Administrator permission.';list.append(empty);return}
  for(const guild of data.servers){
   const card=document.createElement('div');card.className='server';
   const icon=document.createElement('div');icon.className='avatar';
   const src=avatarUrl(guild);if(src){const img=document.createElement('img');img.src=src;img.alt='';icon.append(img)}else icon.textContent=guild.name.slice(0,1).toUpperCase();
   const details=document.createElement('div');const name=document.createElement('strong');name.textContent=guild.name;
   const note=document.createElement('small');note.textContent='PrestoGPT connected · Admin access';
   details.append(name,note);card.append(icon,details);list.append(card);
  }
 }catch(error){$('status').textContent=error.message}
}
$('logout').addEventListener('click',async()=>{await fetch('/api/dashboard/logout',{method:'POST',credentials:'same-origin'});location.reload()});
load();
</script>
</body></html>`;

function cookieValue(req, name) {
  const raw = req.headers.cookie || '';
  for (const part of raw.split(';')) {
    const [key, ...value] = part.trim().split('=');
    if (key === name) return decodeURIComponent(value.join('='));
  }
  return null;
}

function cookieOptions(production) {
  return `Path=/; HttpOnly; SameSite=Lax; Max-Age=${Math.floor(SESSION_TTL / 1000)}${production ? '; Secure' : ''}`;
}

function sessionKey(id) {
  return `temp:dashboard:session:${id}`;
}

function oauthStateKey(state) {
  return `temp:dashboard:oauth:${state}`;
}

function encryptSession(session, secret) {
  const key = crypto.createHash('sha256').update(secret).digest();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(JSON.stringify(session), 'utf8'), cipher.final()]);
  return JSON.stringify({
    iv: iv.toString('base64'),
    tag: cipher.getAuthTag().toString('base64'),
    data: encrypted.toString('base64'),
  });
}

function decryptSession(payload, secret) {
  const stored = typeof payload === 'string' ? JSON.parse(payload) : payload;
  const key = crypto.createHash('sha256').update(secret).digest();
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(stored.iv, 'base64'));
  decipher.setAuthTag(Buffer.from(stored.tag, 'base64'));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(stored.data, 'base64')),
    decipher.final(),
  ]);
  return JSON.parse(decrypted.toString('utf8'));
}

async function getSession(req, client, clientSecret) {
  const id = cookieValue(req, 'prestogpt_session');
  if (!id) return null;
  const key = sessionKey(id);
  const stored = await client.db.get(key, null);
  if (!stored) return null;

  try {
    const session = decryptSession(stored, clientSecret);
    if (!session || session.expiresAt < Date.now()) {
      await client.db.delete(key);
      return null;
    }
    session.expiresAt = Date.now() + SESSION_TTL;
    await client.db.set(key, encryptSession(session, clientSecret), Math.ceil(SESSION_TTL / 1000));
    return session;
  } catch (error) {
    await client.db.delete(key);
    return null;
  }
}

function hasManagePermission(guild) {
  if (guild.owner === true) return true;
  try {
    const permissions = BigInt(guild.permissions || '0');
    return (permissions & 0x8n) === 0x8n || (permissions & 0x20n) === 0x20n;
  } catch {
    return false;
  }
}

export function registerDashboardRoutes(app, client) {
  const production = process.env.NODE_ENV === 'production';
  const clientId = process.env.CLIENT_ID || client.config?.bot?.clientId;
  const clientSecret = process.env.DASHBOARD_CLIENT_SECRET;
  const redirectUri = process.env.DASHBOARD_REDIRECT_URI;
  const missingConfig = () => !clientId || !clientSecret || !redirectUri;

  app.get('/dashboard', (req, res) => res.type('html').send(page));

  app.get('/auth/discord', async (req, res) => {
    if (missingConfig()) return res.status(503).send('Dashboard sign-in is not configured yet. Set DASHBOARD_CLIENT_SECRET and DASHBOARD_REDIRECT_URI in Railway.');
    const state = crypto.randomBytes(24).toString('hex');
    const stateSaved = await client.db.set(oauthStateKey(state), Date.now() + STATE_TTL, Math.ceil(STATE_TTL / 1000));
    if (!stateSaved) return res.status(503).send('Dashboard sign-in storage is temporarily unavailable. Please try again.');
    res.setHeader('Set-Cookie', `prestogpt_oauth_state=${state}; Path=/; HttpOnly; SameSite=Lax; Max-Age=600${production ? '; Secure' : ''}`);
    const params = new URLSearchParams({
      client_id: clientId,
      redirect_uri: redirectUri,
      response_type: 'code',
      scope: 'identify guilds',
      state,
    });
    res.redirect(`https://discord.com/oauth2/authorize?${params.toString()}`);
  });

  app.get('/auth/callback', async (req, res) => {
    const { code, state, error } = req.query;
    const expiresAt = typeof state === 'string' ? await client.db.get(oauthStateKey(state), null) : null;
    const browserState = cookieValue(req, 'prestogpt_oauth_state');
    res.setHeader('Set-Cookie', 'prestogpt_oauth_state=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0');
    if (error || typeof code !== 'string' || !expiresAt || expiresAt < Date.now() || !browserState || browserState !== state) {
      if (typeof state === 'string') await client.db.delete(oauthStateKey(state));
      return res.status(400).send('Discord sign-in was cancelled or the login session expired. Please try again.');
    }
    await client.db.delete(oauthStateKey(state));
    try {
      const tokenResponse = await fetch('https://discord.com/api/v10/oauth2/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          client_id: clientId,
          client_secret: clientSecret,
          grant_type: 'authorization_code',
          code,
          redirect_uri: redirectUri,
        }),
      });
      if (!tokenResponse.ok) throw new Error('Discord token exchange failed');
      const token = await tokenResponse.json();
      const userResponse = await fetch('https://discord.com/api/v10/users/@me', {
        headers: { Authorization: `Bearer ${token.access_token}` },
      });
      if (!userResponse.ok) throw new Error('Discord user lookup failed');
      const user = await userResponse.json();
      const guildResponse = await fetch('https://discord.com/api/v10/users/@me/guilds', {
        headers: { Authorization: `Bearer ${token.access_token}` },
      });
      if (!guildResponse.ok) throw new Error('Discord server lookup failed');
      const userGuilds = await guildResponse.json();
      const eligibleGuilds = userGuilds.filter(hasManagePermission);
      const sessionId = crypto.randomBytes(32).toString('hex');
      const session = {
        user: { id: user.id, username: user.global_name || user.username, avatar: user.avatar },
        accessToken: token.access_token,
        guilds: eligibleGuilds.map(guild => guild.id),
        expiresAt: Date.now() + SESSION_TTL,
      };
      await client.db.set(
        sessionKey(sessionId),
        encryptSession(session, clientSecret),
        Math.ceil(SESSION_TTL / 1000),
      );
      res.setHeader('Set-Cookie', `prestogpt_session=${sessionId}; ${cookieOptions(production)}`);
      res.redirect('/dashboard');
    } catch (err) {
      res.status(502).send('Discord sign-in could not be completed. Please return to the dashboard and try again.');
    }
  });

  app.get('/api/dashboard/me', async (req, res) => {
    const session = await getSession(req, client, clientSecret);
    if (!session) return res.status(401).json({ error: 'Sign in required' });
    const botGuildIds = new Set(client.guilds.cache.keys());
    const guildIds = session.guilds.filter(id => botGuildIds.has(id));
    const userGuilds = await fetch('https://discord.com/api/v10/users/@me/guilds', {
      headers: { Authorization: `Bearer ${session.accessToken}` },
    });
    if (!userGuilds.ok) {
      const sessionId = cookieValue(req, 'prestogpt_session');
      if (sessionId) await client.db.delete(sessionKey(sessionId));
      res.setHeader('Set-Cookie', 'prestogpt_session=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0');
      return res.status(401).json({ error: 'Discord session expired' });
    }
    const freshGuilds = await userGuilds.json();
    const allowed = new Set(freshGuilds.filter(hasManagePermission).map(guild => guild.id));
    const servers = guildIds.filter(id => allowed.has(id)).map(id => {
      const guild = client.guilds.cache.get(id);
      return { id, name: guild.name, icon: guild.icon };
    }).sort((a, b) => a.name.localeCompare(b.name));
    res.json({ user: session.user, servers });
  });

  app.post('/api/dashboard/logout', async (req, res) => {
    const id = cookieValue(req, 'prestogpt_session');
    if (id) await client.db.delete(sessionKey(id));
    res.setHeader('Set-Cookie', 'prestogpt_session=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0');
    res.status(204).end();
  });

}
