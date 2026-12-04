import crypto from 'node:crypto';
import express from 'express';
import { getAutoModConfig, updateAutoModConfig } from './autoModService.js';

const STATE_TTL = 10 * 60 * 1000;
const SESSION_TTL = 7 * 24 * 60 * 60 * 1000;
import { getAiKnowledge, addAiKnowledge, removeAiKnowledge, setAiPersonality } from './aiService.js';

const page = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>PrestoGPT Dashboard</title>
<style>
:root{color-scheme:dark;--bg:#090d16;--panel:#111b2b;--panel2:#0c1422;--line:#22314a;--muted:#9aabc4;--blue:#5795ff;--white:#edf3ff;--green:#48c78e}
*{box-sizing:border-box}body{margin:0;background:radial-gradient(ellipse at 12% 0%,#172b4b 0,transparent 36%),var(--bg);color:var(--white);font:15px Inter,ui-sans-serif,system-ui,sans-serif;min-height:100vh}
header{height:68px;border-bottom:1px solid var(--line);display:flex;align-items:center;justify-content:space-between;padding:0 28px;background:#090d16e8;position:sticky;top:0;z-index:5}.brand{display:flex;align-items:center;gap:11px;font-weight:800}.mark{width:34px;height:34px;border-radius:10px;background:linear-gradient(135deg,#78b4ff,#3866db);display:grid;place-items:center;color:#07101f;font-weight:900}
button,a{font:inherit}button,.btn{border:0;border-radius:9px;background:var(--blue);color:#07101f;font-weight:750;padding:11px 15px;cursor:pointer;text-decoration:none;display:inline-flex;align-items:center;justify-content:center}button.secondary,.btn.secondary{background:#24344d;color:var(--white)}button:disabled{opacity:.5;cursor:wait}
main{max-width:1320px;margin:0 auto;padding:46px 26px}.eyebrow{color:#79aaff;text-transform:uppercase;letter-spacing:2px;font-size:11px;font-weight:800}h1{font-size:clamp(30px,4vw,43px);letter-spacing:-1.4px;margin:10px 0}h2{font-size:21px;margin:0}h3{font-size:16px;margin:0 0 7px}p{color:var(--muted);line-height:1.6}.muted{color:var(--muted)}.hidden{display:none!important}
.panel{background:linear-gradient(145deg,#141f32,#101725);border:1px solid var(--line);border-radius:17px;padding:23px;box-shadow:0 20px 70px #0003}.topline{display:flex;justify-content:space-between;align-items:center;gap:16px;margin-bottom:20px}.server-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:14px}
.server-card{width:100%;text-align:left;background:#0c1422;border:1px solid var(--line);border-radius:14px;padding:17px;display:flex;align-items:center;gap:13px;color:var(--white);min-height:82px}.server-card:hover{border-color:#5795ff;transform:translateY(-1px)}.avatar{width:45px;height:45px;border-radius:13px;background:#263957;display:grid;place-items:center;font-size:18px;font-weight:800;flex:none;overflow:hidden}.avatar img{width:100%;height:100%;object-fit:cover}.server-card small{display:block;color:var(--muted);margin-top:5px}
.workspace{display:grid;grid-template-columns:245px minmax(0,1fr);gap:20px}.sidebar{align-self:start;position:sticky;top:88px;background:#0e1726;border:1px solid var(--line);border-radius:15px;padding:13px}.server-identity{display:flex;align-items:center;gap:10px;padding:8px 8px 15px;border-bottom:1px solid var(--line);margin-bottom:12px}.server-identity strong{display:block;overflow-wrap:anywhere}.nav-label{color:#7387a4;font-size:10px;font-weight:800;letter-spacing:1.5px;padding:12px 10px 6px}.nav-item{width:100%;background:transparent;color:#b9c7dc;justify-content:flex-start;text-align:left;padding:10px;border-radius:8px;font-weight:600}.nav-item:hover,.nav-item.active{background:#1a2b44;color:white}.content{min-width:0}.metric-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:12px;margin:20px 0}.metric{background:var(--panel2);border:1px solid var(--line);border-radius:12px;padding:16px}.metric strong{font-size:24px;display:block;margin-top:7px}.module-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px}.module{background:var(--panel2);border:1px solid var(--line);border-radius:12px;padding:16px;min-height:115px}.module .tag{font-size:10px;color:#8fb8ff;text-transform:uppercase;letter-spacing:1px;font-weight:800}.module p{font-size:13px;margin:8px 0 0}.form-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:15px}.field{display:flex;flex-direction:column;gap:7px}.field label{font-size:13px;color:#c6d3e6;font-weight:650}input,textarea,select{width:100%;background:#09111e;color:var(--white);border:1px solid #2b3b55;border-radius:9px;padding:11px;font:inherit}textarea{min-height:125px;resize:vertical}.check{display:flex;align-items:center;gap:10px;background:#0c1422;border:1px solid var(--line);padding:12px;border-radius:10px}.check input{width:auto}.actions{display:flex;gap:10px;align-items:center;margin-top:18px;flex-wrap:wrap}.notice{color:var(--muted);font-size:13px;min-height:20px}.entry{padding:13px;background:#0c1422;border:1px solid var(--line);border-radius:10px;margin-top:9px}.entry strong{display:block;margin-bottom:5px}.back{background:transparent;color:#a9bad2;padding:7px 8px}.empty{padding:25px;text-align:center;border:1px dashed #34445d;border-radius:12px;color:var(--muted)}
@media(max-width:850px){.workspace{grid-template-columns:1fr}.sidebar{position:static}.nav-list{display:grid;grid-template-columns:repeat(2,minmax(0,1fr))}.server-identity{padding-bottom:10px}}@media(max-width:560px){main{padding:28px 15px}header{padding:0 15px}.panel{padding:17px}.topline{align-items:flex-start;flex-direction:column}.nav-list{grid-template-columns:1fr 1fr}}
</style></head><body>
<header><div class="brand"><div class="mark">P</div>PrestoGPT <span class="muted" style="font-weight:500">/ Control Center</span></div><div style="display:flex;align-items:center;gap:12px"><span id="account" class="muted"></span><button id="logout" class="secondary hidden">Sign out</button></div></header>
<main><section id="loginView"><div class="eyebrow">Control center</div><h1>Your servers. One place.</h1><p>Manage every part of your Discord server from one central dashboard.</p><div class="panel"><div class="topline"><div><h2>Welcome to PrestoGPT</h2><p style="margin:6px 0 0">Connect your Discord account to get started.</p></div><a class="btn" href="/auth/discord">Continue with Discord</a></div><div class="muted">Your Discord account is not connected.</div></div></section>
<section id="serverListView" class="hidden"><div class="eyebrow">Your workspace</div><h1>Your servers.</h1><p>Select a server to open its control center.</p><div id="servers" class="server-grid"></div></section>
<section id="serverView" class="hidden"><div class="topline"><button id="back" class="secondary">← All servers</button><span id="serverStatus" class="muted"></span></div><div class="workspace"><aside class="sidebar"><div class="server-identity"><div id="sideAvatar" class="avatar">P</div><div><strong id="sideName">Server</strong><small class="muted">Server control panel</small></div></div><div class="nav-list" id="navigation"></div></aside><div class="content"><div id="pageContent"></div></div></div></section>
</main>
<script>
const $=id=>document.getElementById(id);let me=null,activeGuild=null,activePage='overview',guilds=[];
const groups=[['GENERAL',[['overview','Overview'],['server-settings','Server Settings']]],['MODERATION',[['moderation','Moderation'],['automod','AutoMod'],['anti-raid','Anti-Raid'],['logging','Logging']]],['AI SYSTEMS',[['ai','AI Configuration'],['knowledge','Knowledge Base']]],['COMMUNITY',[['welcome','Welcome & Roles'],['tickets','Tickets'],['leveling','Leveling & Economy'],['giveaways','Giveaways'],['suggestions','Suggestions']]],['TOOLS',[['custom-commands','Custom Commands'],['embeds','Embed Builder'],['statistics','Statistics'],['integrations','Integrations'],['permissions','Permissions']]]];
const titles=Object.fromEntries(groups.flatMap(g=>g[1]).map(x=>[x[0],x[1]]));
async function api(path,options={}){const r=await fetch(path,{credentials:'same-origin',headers:{'Content-Type':'application/json',...(options.headers||{})},...options});const data=r.status===204?{}:await r.json().catch(()=>({error:'Unexpected server response'}));if(!r.ok)throw new Error(data.error||'Request failed');return data}
function avatar(g){return g.icon?'https://cdn.discordapp.com/icons/'+g.id+'/'+g.icon+'.png?size=96':null}
function show(id){['loginView','serverListView','serverView'].forEach(x=>$(x).classList.toggle('hidden',x!==id))}
function renderServers(){const root=$('servers');root.replaceChildren();guilds.forEach(g=>{const b=document.createElement('button');b.className='server-card';const a=document.createElement('div');a.className='avatar';const src=avatar(g);if(src){const im=document.createElement('img');im.src=src;im.alt='';a.append(im)}else a.textContent=g.name.slice(0,1).toUpperCase();const d=document.createElement('div');const n=document.createElement('strong');n.textContent=g.name;const s=document.createElement('small');s.textContent='PrestoGPT connected · Admin access';d.append(n,s);b.append(a,d);b.addEventListener('click',()=>openServer(g.id));root.append(b)})}
async function load(){try{me=await api('/api/dashboard/me');$('account').textContent=me.user.username;$('logout').classList.remove('hidden');guilds=me.servers;renderServers();show('serverListView')}catch(e){show('loginView')}}
function renderNav(){const root=$('navigation');root.replaceChildren();groups.forEach(([label,items])=>{const l=document.createElement('div');l.className='nav-label';l.textContent=label;root.append(l);items.forEach(([key,name])=>{const b=document.createElement('button');b.className='nav-item'+(activePage===key?' active':'');b.textContent=name;b.addEventListener('click',()=>{activePage=key;renderNav();renderPage()});root.append(b)})})}
async function openServer(id){activeGuild=guilds.find(g=>g.id===id);if(!activeGuild)return;activePage='overview';$('sideName').textContent=activeGuild.name;const src=avatar(activeGuild);$('sideAvatar').innerHTML=src?'<img alt="" src="'+src+'">':activeGuild.name.slice(0,1).toUpperCase();$('serverStatus').textContent='Connected';renderNav();show('serverView');await renderPage()}
function heading(title,desc){return '<div class="eyebrow">'+activeGuild.name.replace(/[&<>"]/g,'')+' / CONTROL PANEL</div><h1>'+title+'</h1><p>'+desc+'</p>'}
function module(title,desc,status='Available'){return '<div class="module"><div class="tag">'+status+'</div><h3 style="margin-top:9px">'+title+'</h3><p>'+desc+'</p></div>'}
async function renderPage(){const root=$('pageContent');root.innerHTML='<div class="panel"><p>Loading settings…</p></div>';try{
if(activePage==='overview'){const d=await api('/api/dashboard/guild/'+activeGuild.id);root.innerHTML=heading('Server overview','Your server at a glance. Choose a module from the sidebar to configure it.')+'<div class="metric-grid"><div class="metric"><span class="muted">Members</span><strong>'+d.memberCount+'</strong></div><div class="metric"><span class="muted">Channels</span><strong>'+d.channelCount+'</strong></div><div class="metric"><span class="muted">Roles</span><strong>'+d.roleCount+'</strong></div><div class="metric"><span class="muted">AI provider</span><strong style="font-size:17px">'+d.aiConfigured+'</strong></div></div><div class="panel"><h2>Server modules</h2><p>Manage your bot features from dedicated pages.</p><div class="module-grid">'+module('Moderation','Warnings, cases and moderation tools')+module('AutoMod','Filters, thresholds and punishments')+module('AI Configuration','Personality and server instructions')+module('Knowledge Base','Teach PrestoGPT about this server')+module('Tickets','Ticket panels and workflows','Planned')+module('Welcome & Roles','Member onboarding and role automation','Planned')+'</div></div>'}
else if(activePage==='automod'){const d=await api('/api/dashboard/guild/'+activeGuild.id+'/automod');const c=d.config;root.innerHTML=heading('AutoMod','Configure automatic message filtering and enforcement.')+'<div class="panel"><h2>Detection settings</h2><p>Changes apply to this server immediately after saving.</p><div class="form-grid"><label class="check"><input id="amEnabled" type="checkbox" '+(c.enabled?'checked':'')+'> Enable AutoMod</label><label class="check"><input id="amInvite" type="checkbox" '+(c.inviteFilter?'checked':'')+'> Block Discord invite links</label><label class="check"><input id="amSpam" type="checkbox" '+(c.spamFilter?'checked':'')+'> Detect spam and repeated messages</label><label class="check"><input id="amCaps" type="checkbox" '+(c.capsFilter?'checked':'')+'> Detect excessive caps</label><label class="check"><input id="amMentions" type="checkbox" '+(c.mentionFilter?'checked':'')+'> Detect mass mentions</label><label class="check"><input id="amRaid" type="checkbox" '+(c.raidMode?'checked':'')+'> Enable anti-raid join protection</label><div class="field"><label for="amMaxMentions">Maximum mentions</label><input id="amMaxMentions" type="number" min="2" max="50" value="'+c.maxMentions+'"></div><div class="field"><label for="amSpamCount">Messages before spam action</label><input id="amSpamCount" type="number" min="3" max="15" value="'+c.spamCount+'"></div><div class="field"><label for="amPunishment">Punishment</label><select id="amPunishment"><option value="delete" '+(c.punishment==='delete'?'selected':'')+'>Delete message</option><option value="timeout" '+(c.punishment==='timeout'?'selected':'')+'>Delete + 5-minute timeout</option></select></div><div class="field"><label for="amLog">Log channel ID (optional)</label><input id="amLog" value="'+(c.logChannelId||'')+'" placeholder="Discord channel ID"></div></div><div class="actions"><button id="saveAuto">Save AutoMod settings</button><span id="autoNotice" class="notice"></span></div></div>'; $('saveAuto').onclick=async()=>{const payload={enabled:$('amEnabled').checked,inviteFilter:$('amInvite').checked,spamFilter:$('amSpam').checked,capsFilter:$('amCaps').checked,mentionFilter:$('amMentions').checked,raidMode:$('amRaid').checked,maxMentions:Number($('amMaxMentions').value),spamCount:Number($('amSpamCount').value),punishment:$('amPunishment').value,logChannelId:$('amLog').value.trim()||null};try{await api('/api/dashboard/guild/'+activeGuild.id+'/automod',{method:'PUT',body:JSON.stringify(payload)});$('autoNotice').textContent='Settings saved.'}catch(e){$('autoNotice').textContent=e.message}}}
else if(activePage==='ai'){const d=await api('/api/dashboard/guild/'+activeGuild.id+'/ai');root.innerHTML=heading('AI configuration','Control how PrestoGPT behaves in this server.')+'<div class="panel"><div class="form-grid"><div class="field"><label for="aiPersonality">Default personality</label><select id="aiPersonality">'+[['presto','Presto (Default)'],['balanced','Balanced'],['friendly','Friendly'],['professional','Professional'],['witty','Witty'],['concise','Concise'],['roleplay','Roleplay']].map(([v,n])=>'<option value="'+v+'" '+((d.settings.personality||'presto')===v?'selected':'')+'>'+n+'</option>').join('')+'</select></div><div class="field"><label>AI provider status</label><input disabled value="'+(d.configured?'Configured':'Not configured')+'"></div></div><div class="field" style="margin-top:15px"><label for="aiInstructions">Server-wide AI instructions</label><textarea id="aiInstructions" maxlength="1800" placeholder="Set guidance, tone, boundaries, or server-specific context…">'+(d.settings.instructions||'')+'</textarea></div><div class="actions"><button id="saveAi">Save AI settings</button><span id="aiNotice" class="notice"></span></div></div>';$('saveAi').onclick=async()=>{try{await api('/api/dashboard/guild/'+activeGuild.id+'/ai',{method:'PUT',body:JSON.stringify({personality:$('aiPersonality').value,instructions:$('aiInstructions').value})});$('aiNotice').textContent='AI settings saved.'}catch(e){$('aiNotice').textContent=e.message}}}
else if(activePage==='knowledge'){const d=await api('/api/dashboard/guild/'+activeGuild.id+'/knowledge');root.innerHTML=heading('AI knowledge base','Manage the server information PrestoGPT can reference.')+'<div class="panel"><h2>Add an entry</h2><div class="form-grid" style="margin-top:14px"><div class="field"><label for="knowTitle">Title</label><input id="knowTitle" maxlength="80" placeholder="Server rules"></div><div class="field"><label for="knowContent">Information</label><textarea id="knowContent" maxlength="900" placeholder="Write the information PrestoGPT should know…"></textarea></div></div><div class="actions"><button id="addKnow">Add knowledge</button><span id="knowNotice" class="notice"></span></div><h2 style="margin-top:28px">Saved entries ('+d.entries.length+'/40)</h2><div id="knowledgeEntries">'+(d.entries.length?d.entries.map((e,i)=>'<div class="entry"><strong>'+escapeHtml(e.title)+'</strong><p>'+escapeHtml(e.content)+'</p><button class="secondary" data-remove="'+(i+1)+'">Remove</button></div>').join(''):'<div class="empty">No knowledge entries yet.</div>')+'</div></div>';$('addKnow').onclick=async()=>{try{await api('/api/dashboard/guild/'+activeGuild.id+'/knowledge',{method:'POST',body:JSON.stringify({title:$('knowTitle').value,content:$('knowContent').value})});await renderPage()}catch(e){$('knowNotice').textContent=e.message}};root.querySelectorAll('[data-remove]').forEach(b=>b.onclick=async()=>{if(!confirm('Remove this knowledge entry?'))return;try{await api('/api/dashboard/guild/'+activeGuild.id+'/knowledge/'+b.dataset.remove,{method:'DELETE'});await renderPage()}catch(e){alert(e.message)}})}
else{root.innerHTML=heading(titles[activePage]||'Module','This module has its own dedicated configuration page in the PrestoGPT roadmap.')+'<div class="panel"><div class="eyebrow">Module not connected yet</div><h2 style="margin-top:10px">'+(titles[activePage]||'Coming soon')+'</h2><p>This section is in the control-center navigation. Its controls will be connected to the bot system in a later update. Nothing here is pretending to be configurable before it is implemented.</p></div>'}
}catch(e){root.innerHTML='<div class="panel"><h2>Could not load this page</h2><p>'+escapeHtml(e.message)+'</p></div>'}}
function escapeHtml(s){return String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
$('back').onclick=()=>show('serverListView');$('logout').onclick=async()=>{await fetch('/api/dashboard/logout',{method:'POST',credentials:'same-origin'});location.reload()};load();
</script></body></html>`;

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
  app.use(express.json({ limit: '32kb' }));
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


  async function authorizeGuild(req, res, guildId) {
    const session = await getSession(req, client, clientSecret);
    if (!session) { res.status(401).json({ error: 'Sign in required' }); return null; }
    if (!/^\\d{17,20}$/.test(guildId || '') || !session.guilds.includes(guildId) || !client.guilds.cache.has(guildId)) {
      res.status(403).json({ error: 'You do not have access to this server.' }); return null;
    }
    const response = await fetch('https://discord.com/api/v10/users/@me/guilds', {
      headers: { Authorization: `Bearer ${session.accessToken}` },
    });
    if (!response.ok) { res.status(401).json({ error: 'Discord session expired. Please sign in again.' }); return null; }
    const guilds = await response.json();
    if (!guilds.some(g => g.id === guildId && hasManagePermission(g))) {
      res.status(403).json({ error: 'Your Manage Server permission is required.' }); return null;
    }
    return client.guilds.cache.get(guildId);
  }

  app.get('/api/dashboard/guild/:guildId', async (req, res) => {
    const guild = await authorizeGuild(req, res, req.params.guildId);
    if (!guild) return;
    const settings = await client.db.get(`guild:${guild.id}:ai:settings`, {});
    res.json({
      id: guild.id, name: guild.name, memberCount: guild.memberCount || 0,
      channelCount: guild.channels.cache.size, roleCount: guild.roles.cache.size,
      aiConfigured: process.env.AI_API_KEY ? 'Configured' : 'Not configured',
      aiPersonality: settings?.personality || 'presto',
    });
  });

  app.get('/api/dashboard/guild/:guildId/automod', async (req, res) => {
    const guild = await authorizeGuild(req, res, req.params.guildId);
    if (!guild) return;
    res.json({ config: await getAutoModConfig(client, guild.id) });
  });

  app.put('/api/dashboard/guild/:guildId/automod', async (req, res) => {
    const guild = await authorizeGuild(req, res, req.params.guildId);
    if (!guild) return;
    const body = req.body || {};
    const number = (value, min, max, fallback) => Number.isInteger(Number(value)) ? Math.min(max, Math.max(min, Number(value))) : fallback;
    const updates = {
      enabled: body.enabled === true, inviteFilter: body.inviteFilter === true,
      spamFilter: body.spamFilter === true, capsFilter: body.capsFilter === true,
      mentionFilter: body.mentionFilter === true, raidMode: body.raidMode === true,
      maxMentions: number(body.maxMentions, 2, 50, 5), spamCount: number(body.spamCount, 3, 15, 5),
      punishment: body.punishment === 'delete' ? 'delete' : 'timeout',
      logChannelId: typeof body.logChannelId === 'string' && /^\\d{17,20}$/.test(body.logChannelId) ? body.logChannelId : null,
    };
    const config = await updateAutoModConfig(client, guild.id, updates);
    res.json({ success: true, config });
  });

  app.get('/api/dashboard/guild/:guildId/ai', async (req, res) => {
    const guild = await authorizeGuild(req, res, req.params.guildId);
    if (!guild) return;
    const settings = await client.db.get(`guild:${guild.id}:ai:settings`, {});
    res.json({ settings: settings && typeof settings === 'object' ? settings : {}, configured: Boolean(process.env.AI_API_KEY) });
  });

  app.put('/api/dashboard/guild/:guildId/ai', async (req, res) => {
    const guild = await authorizeGuild(req, res, req.params.guildId);
    if (!guild) return;
    const { personality, instructions } = req.body || {};
    const allowed = ['presto', 'balanced', 'friendly', 'professional', 'witty', 'concise', 'roleplay'];
    if (personality && !allowed.includes(personality)) return res.status(400).json({ error: 'Invalid AI personality.' });
    if (typeof instructions !== 'string' || instructions.length > 1800) return res.status(400).json({ error: 'Instructions must be 1,800 characters or fewer.' });
    if (personality) await setAiPersonality(client, guild.id, personality);
    if (Object.hasOwn(req.body || {}, 'instructions')) {
      const key = `guild:${guild.id}:ai:settings`;
      const current = await client.db.get(key, {});
      const next = { ...(current && typeof current === 'object' ? current : {}) };
      if (instructions.trim()) next.instructions = instructions.trim();
      else delete next.instructions;
      if (Object.keys(next).length) await client.db.set(key, next);
      else await client.db.delete(key);
    }
    res.json({ success: true });
  });

  app.get('/api/dashboard/guild/:guildId/knowledge', async (req, res) => {
    const guild = await authorizeGuild(req, res, req.params.guildId);
    if (!guild) return;
    res.json({ entries: await getAiKnowledge(client, guild.id) });
  });

  app.post('/api/dashboard/guild/:guildId/knowledge', async (req, res) => {
    const guild = await authorizeGuild(req, res, req.params.guildId);
    if (!guild) return;
    const { title, content } = req.body || {};
    if (typeof title !== 'string' || typeof content !== 'string' || !title.trim() || !content.trim() || title.length > 80 || content.length > 900) {
      return res.status(400).json({ error: 'Enter a title (up to 80 characters) and information (up to 900 characters).' });
    }
    const result = await addAiKnowledge(client, guild.id, title, content);
    if (!result.added) return res.status(409).json({ error: result.reason === 'duplicate' ? 'An entry with that title already exists.' : 'The knowledge base is full (40 entries).' });
    res.status(201).json({ success: true, entries: result.entries });
  });

  app.delete('/api/dashboard/guild/:guildId/knowledge/:index', async (req, res) => {
    const guild = await authorizeGuild(req, res, req.params.guildId);
    if (!guild) return;
    const index = Number(req.params.index);
    if (!Number.isInteger(index) || index < 1 || index > 40) return res.status(400).json({ error: 'Invalid entry number.' });
    const result = await removeAiKnowledge(client, guild.id, index);
    if (!result.removed) return res.status(404).json({ error: 'Knowledge entry not found.' });
    res.json({ success: true });
  });

  app.post('/api/dashboard/logout', async (req, res) => {
    const id = cookieValue(req, 'prestogpt_session');
    if (id) await client.db.delete(sessionKey(id));
    res.setHeader('Set-Cookie', 'prestogpt_session=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0');
    res.status(204).end();
  });

}
