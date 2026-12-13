import React,{useState,useEffect,useRef} from 'react';
import {createRoot} from 'react-dom/client';
import {BrowserRouter,Routes,Route,NavLink,Navigate,useNavigate,useLocation} from 'react-router-dom';
import {Palette,BookOpen,Pencil,Heart} from 'lucide-react';
import {BarChart,Bar,XAxis,YAxis,ResponsiveContainer} from 'recharts';
import './index.css';

async function api(path,method='GET',body){
  const r=await fetch('/api'+path,{method,headers:{'Content-Type':'application/json'},body:body&&JSON.stringify(body)});
  const d=await r.json().catch(()=>({}));
  if(!r.ok) throw Error(typeof d.detail==='string'?d.detail:'Check your input and that the server is running');
  return d;
}
const run=f=>async(...a)=>{try{await f(...a)}catch(e){alert(e.message)}};
function useData(path,init){const [d,set]=useState(init);const load=run(async()=>set(await api(path)));useEffect(()=>{load()},[path]);return [d,load]}
const img=w=>`/api/works/${w.id}/image`;
const ARTS=[['painting','Painting','Transform your imagination into beautiful visual artwork.',Palette],['story','Story Writing','Turn images, ideas and imagination into meaningful stories.',BookOpen],['drawing','Drawing','Express your creativity through lines, colours and illustrations.',Pencil]];

function Login({done}){
  const [reg,setReg]=useState(false),[f,set]=useState({email:'',password:'',confirm:'',name:''});
  const input=(k,label,type='text')=><input aria-label={label} placeholder={label} type={type} value={f[k]} onChange={e=>set({...f,[k]:e.target.value})} required={k!=='name'} minLength={type==='password'?8:undefined}/>;
  const submit=run(async e=>{e.preventDefault();if(reg&&f.password!==f.confirm)throw Error('Passwords do not match');await api(reg?'/register':'/login','POST',f);done()});
  return <main className="min-h-screen grid place-items-center p-4" style={{background:'linear-gradient(135deg,#123B50 65%,#A65E43 65%)'}}>
    <form onSubmit={submit} className="card w-full max-w-sm"><h1>ARTAI</h1><p>Imagine. Create. Express. Share.</p>
      {reg&&input('name','Username')}{input('email','Email','email')}{input('password','Password (8+ characters)','password')}{reg&&input('confirm','Confirm password','password')}
      <button>{reg?'Create account':'Log in'}</button><a className="cursor-pointer underline" onClick={()=>setReg(!reg)}>{reg?'I already have an account':'Create an account'}</a></form></main>;
}
function Choose({me,reload}){
  const [sel,set]=useState(me.interests),go=useNavigate();
  return <><h1>Choose Your Creative Journey</h1><p>Every imagination has a different way of expressing itself. Discover yours.</p>
    <div className="grid3">{ARTS.map(([k,t,d,I])=><div key={k} className="card" style={sel.includes(k)?{borderColor:'#C18460'}:{}}>
      <div className="grid place-items-center h-36 rounded" style={{background:'#123B50'}}><I size={64} color="#C18460"/></div><h3>{t}</h3><p>{d}</p>
      <button onClick={()=>set(sel.includes(k)?sel.filter(x=>x!==k):[...sel,k])}>{sel.includes(k)?'Selected':'Explore'}</button></div>)}</div>
    <button disabled={!sel.length} onClick={run(async()=>{await api('/me','PUT',{...me,interests:sel});await reload();go('/')})}>Continue</button></>;
}
function Home({me}){
  const [w]=useData('/works',[]),[s]=useData('/stats',{likes:0,week:[]}),go=useNavigate();
  const n=k=>w.filter(x=>x.kind===k).length;
  const days=[...Array(7)].map((_,i)=>{const d=new Date(Date.now()-(6-i)*864e5).toISOString().slice(0,10);return {day:d.slice(5),works:s.week.find(x=>x.day===d)?.n||0}});
  return <><h1>Welcome, {me.name}</h1><p>Your interests: {me.interests.join(', ')}</p>
    <div className="grid3">{[['Total creations',w.length],['Paintings',n('painting')],['Stories',n('story')],['Drawings',n('drawing')],['Community posts',w.filter(x=>x.published).length],['Likes received',s.likes]].map(([a,b])=><div className="card" key={a}><span>{a}</span><h1>{b}</h1></div>)}</div>
    <div className="card"><h3>Weekly activity</h3><ResponsiveContainer height={200}><BarChart data={days}><XAxis dataKey="day" stroke="#E8E3DA"/><YAxis allowDecimals={false} stroke="#E8E3DA"/><Bar dataKey="works" fill="#C18460"/></BarChart></ResponsiveContainer></div>
    <p>Milestones: {[[1,'First creation'],[10,'10 creations'],[50,'50 creations']].map(([k,t])=>`${w.length>=k?'✓':'○'} ${t}`).join('   ')}</p>
    <div className="flex gap-2 flex-wrap">{[['/painting','Create Painting'],['/story','Write a Story'],['/drawing','Start Drawing'],['/community','Explore Community']].map(([p,t])=><button key={p} onClick={()=>go(p)}>{t}</button>)}</div>
    <h2>Continue Your Creative Journey</h2><div className="grid3">{w.slice(0,3).map(x=><Work key={x.id} w={x}/>)}</div>{!w.length&&<p>Nothing yet. Create your first piece above.</p>}</>;
}
function Work({w,reload}){
  const [open,set]=useState(false),go=useNavigate();
  return <div className="card"><img src={img(w)} alt={w.title}/><h3>{w.title||'Untitled'}</h3><small>{w.kind}, {w.created.slice(0,10)}, {w.source}</small>
    {open&&w.content&&<p className="whitespace-pre-wrap">{w.content}</p>}
    <div className="flex gap-2 flex-wrap">
      <button onClick={()=>set(!open)}>View</button>
      {w.kind==='story'&&<button onClick={()=>go('/story',{state:w})}>Edit</button>}
      <a className="btn" href={img(w)} download={`artai-${w.id}.png`}>Download</a>
      {reload&&<>{w.kind!=='story'&&<button onClick={run(async()=>{const t=prompt('Title',w.title);if(t){await api('/works/'+w.id,'PUT',{...w,title:t});reload()}})}>Rename</button>}
      <button onClick={run(async()=>{await api('/works/'+w.id,'PUT',{...w,published:!w.published});reload()})}>{w.published?'Unpublish':'Publish'}</button>
      <button onClick={run(async()=>{if(confirm('Delete this work?')){await api('/works/'+w.id,'DELETE');reload()}})}>Delete</button></>}
    </div></div>;
}
const STYLES=['Oil Painting','Watercolor','Acrylic','Abstract','Realism','Impressionism','Surrealism','Digital Painting','Fantasy','Landscape','Portrait','Minimalism','Concept Art'];
function Generator({kind,onDone}){
  const [f,set]=useState({prompt:'',style:'Oil Painting',mood:'',negative:'',ratio:'1:1'}),[busy,setB]=useState(false);
  const field=(k,p)=><input placeholder={p} value={f[k]} onChange={e=>set({...f,[k]:e.target.value})}/>;
  const pick=(k,o)=><select value={f[k]} onChange={e=>set({...f,[k]:e.target.value})}>{o.map(x=><option key={x}>{x}</option>)}</select>;
  return <div className="card"><textarea rows="3" placeholder="Describe the image you imagine" value={f.prompt} onChange={e=>set({...f,prompt:e.target.value})}/>
    {pick('style',STYLES)}{field('mood','Mood, colour palette, composition')}{field('negative','Negative prompt (external model only)')}{pick('ratio',['1:1','4:3','16:9','9:16'])}
    <button disabled={busy||f.prompt.length<3} onClick={run(async()=>{setB(true);try{onDone(await api('/generate','POST',{...f,kind}))}finally{setB(false)}})}>{busy?'Generating…':'Generate image'}</button></div>;
}
function Painting(){
  const [w,set]=useState(null);
  return <><h1>Painting studio</h1><Generator kind="painting" onDone={set}/>{w&&<div className="max-w-xl"><p>Saved privately to your gallery.</p><Work key={w.id+'-'+w.published} w={w} reload={run(async()=>set((await api('/works')).find(x=>x.id===w.id)||null))}/></div>}</>;
}
const TOOLS=['Continue my story','Improve my writing','Correct grammar','Suggest a title','Expand this paragraph','Suggest alternative endings','Describe the characters','Improve vocabulary'];
function Story(){
  const [w,set]=useState(useLocation().state),[status,setS]=useState(''),[tip,setTip]=useState(''),[task,setTask]=useState(TOOLS[0]),dirty=useRef(false);
  const save=run(async(x=w)=>{await api('/works/'+x.id,'PUT',x);setS(x.published?'Published':'Draft saved')});
  useEffect(()=>{if(!dirty.current)return;const t=setTimeout(()=>save(w),1200);return()=>clearTimeout(t)},[w]);
  const change=p=>{dirty.current=true;setS('Unsaved');set({...w,...p})};
  return <><h1>Story studio</h1><Generator kind="story" onDone={x=>{dirty.current=false;set(x);setS('')}}/>
    {w&&<div className="card max-w-3xl"><img src={img(w)} alt={w.prompt}/><small>{w.source}</small><h3>Your imagination starts here. What story does this image tell?</h3>
      <input placeholder="Story title" value={w.title} maxLength="100" onChange={e=>change({title:e.target.value})}/>
      <textarea rows="12" placeholder="Write your story" value={w.content} onChange={e=>change({content:e.target.value})}/>
      <small>{w.content.trim().split(/\s+/).filter(Boolean).length} words. {status}</small>
      <div className="flex gap-2"><button onClick={()=>save()}>Save draft</button><button onClick={()=>{const x={...w,published:1};set(x);save(x)}}>Publish story</button></div>
      <select value={task} onChange={e=>setTask(e.target.value)}>{TOOLS.map(t=><option key={t}>{t}</option>)}</select>
      <button disabled={!w.content} onClick={run(async()=>setTip((await api('/assist','POST',{task,text:w.content})).suggestion))}>Get AI suggestion</button>
      {tip&&<p className="whitespace-pre-wrap">{tip}</p>}
      <h3>Preview</h3><h2>{w.title}</h2><p className="whitespace-pre-wrap">{w.content}</p></div>}</>;
}
function Drawing(){
  const ref=useRef(),[tool,setT]=useState('pencil'),[color,setC]=useState('#123B50'),[size,setS]=useState(8),[title,setTi]=useState('My drawing'),hist=useRef([]),redo=useRef([]),down=useRef(false);
  const ctx=()=>ref.current.getContext('2d');
  const snap=()=>ctx().getImageData(0,0,900,600);
  const clear=()=>{ctx().fillStyle='#F8FAFC';ctx().fillRect(0,0,900,600)};
  useEffect(clear,[]);
  const pos=e=>{const r=ref.current.getBoundingClientRect();return [(e.clientX-r.left)*900/r.width,(e.clientY-r.top)*600/r.height]};
  const start=e=>{hist.current.push(snap());redo.current=[];down.current=true;e.target.setPointerCapture(e.pointerId);const c=ctx();c.lineCap=c.lineJoin='round';c.lineWidth=tool==='pencil'?size/3:size;c.strokeStyle=tool==='eraser'?'#F8FAFC':color;c.beginPath();c.moveTo(...pos(e));c.lineTo(...pos(e));c.stroke()};
  const move=e=>{if(down.current){ctx().lineTo(...pos(e));ctx().stroke()}};
  const step=(a,b)=>{if(a.current.length){b.current.push(snap());ctx().putImageData(a.current.pop(),0,0)}};
  return <><h1>Drawing canvas</h1><div className="flex gap-2 flex-wrap items-center">
    {['pencil','brush','eraser'].map(t=><button key={t} style={{outline:tool===t?'2px solid #E8E3DA':''}} onClick={()=>setT(t)}>{t}</button>)}
    <input type="color" aria-label="Colour" style={{width:60,height:40}} value={color} onChange={e=>setC(e.target.value)}/><input type="range" aria-label="Brush size" style={{width:140}} min="2" max="50" value={size} onChange={e=>setS(+e.target.value)}/>
    <button onClick={()=>step(hist,redo)}>Undo</button><button onClick={()=>step(redo,hist)}>Redo</button><button onClick={()=>{hist.current.push(snap());clear()}}>Clear</button></div>
    <canvas ref={ref} width="900" height="600" style={{touchAction:'none',width:'100%',maxWidth:900}} onPointerDown={start} onPointerMove={move} onPointerUp={()=>down.current=false}/>
    <input value={title} onChange={e=>setTi(e.target.value)}/><div className="flex gap-2">
    <button onClick={run(async()=>{await api('/drawings','POST',{title,image:ref.current.toDataURL()});alert('Saved to gallery')})}>Save drawing</button>
    <button onClick={()=>{const a=document.createElement('a');a.href=ref.current.toDataURL();a.download='drawing.png';a.click()}}>Download</button></div></>;
}
function Gallery(){
  const [w,load]=useData('/works',[]),[k,set]=useState('all');
  return <><h1>My gallery</h1><div className="flex gap-2">{['all','painting','story','drawing'].map(x=><button key={x} onClick={()=>set(x)} style={{opacity:k===x?1:.6}}>{x}</button>)}</div>
    <div className="grid3">{w.filter(x=>k==='all'||x.kind===k).map(x=><Work key={x.id+'-'+x.published+x.title} w={x} reload={load}/>)}</div>{!w.length&&<p>Your gallery is empty. Make something in a studio.</p>}</>;
}
function Community(){
  const [posts,load]=useData('/feed',[]),[s,setS]=useState(''),[k,setK]=useState(''),[pop,setP]=useState(false);
  const list=posts.filter(p=>(!k||p.kind===k)&&p.title.toLowerCase().includes(s.toLowerCase()));
  if(pop)list.sort((a,b)=>b.likes-a.likes);
  return <><h1>Community</h1><input placeholder="Search titles" value={s} onChange={e=>setS(e.target.value)}/>
    <div className="flex gap-2"><select value={k} onChange={e=>setK(e.target.value)}><option value="">All categories</option><option>painting</option><option>story</option><option>drawing</option></select><button onClick={()=>setP(!pop)}>{pop?'Popular':'Recent'}</button></div>
    <div className="grid3">{list.map(p=><article className="card" key={p.id}><b title={p.bio}>{p.author}</b><img src={img(p)} alt={p.title}/><h3>{p.title}</h3><small>{p.kind}, {p.created.slice(0,10)}</small><p className="whitespace-pre-wrap">{p.content||p.prompt}</p>
      <button onClick={run(async()=>{await api(`/works/${p.id}/like`,'POST');load()})}><Heart className="inline" size={16} fill={p.liked?'currentColor':'none'}/> {p.likes}</button>
      {p.comments.map((c,i)=><small key={i}><b>{c.author}</b>: {c.body}</small>)}
      <input placeholder="Add a comment, then press Enter" onKeyDown={run(async e=>{const el=e.target;if(e.key==='Enter'&&el.value.trim()){await api(`/works/${p.id}/comments`,'POST',{body:el.value});el.value='';load()}})}/></article>)}</div>
    {!list.length&&<p>No posts yet. Publish a work from your gallery.</p>}</>;
}
function Profile({me,reload}){
  const [f,set]=useState(me),[w]=useData('/works',[]);
  return <><h1>Profile</h1><div className="card max-w-lg"><h1>{me.name.slice(0,2).toUpperCase()}</h1><p>{w.length} creations, {w.filter(x=>x.kind==='story').length} stories, {w.filter(x=>x.published).length} published</p>
    <input aria-label="Username" value={f.name} onChange={e=>set({...f,name:e.target.value})}/><textarea aria-label="Biography" placeholder="Short biography" value={f.bio} onChange={e=>set({...f,bio:e.target.value})}/>
    <button onClick={run(async()=>{await api('/me','PUT',f);reload()})}>Save profile</button></div></>;
}
function App(){
  const [me,set]=useState(),go=useNavigate();
  const load=()=>api('/me').then(set).catch(()=>set(null));
  useEffect(()=>{load()},[]);
  if(me===undefined)return null;
  if(!me)return <Login done={()=>{go('/');load()}}/>;
  const p={me,reload:load};
  return <><nav className="flex gap-4 flex-wrap items-center p-4" style={{background:'#123B50'}}><b>ARTAI</b>
    {[['/','Home'],['/choose','Art forms'],['/painting','Painting'],['/story','Story'],['/drawing','Drawing'],['/gallery','Gallery'],['/community','Community'],['/profile','Profile']].map(([to,t])=><NavLink key={to} to={to} className={({isActive})=>isActive?'on':''}>{t}</NavLink>)}
    <button onClick={run(async()=>{await api('/logout','POST');set(null)})}>Log out</button></nav>
    <main className="max-w-6xl mx-auto p-4 flex flex-col gap-4"><Routes>
      <Route path="/" element={me.interests.length?<Home {...p}/>:<Navigate to="/choose"/>}/><Route path="/choose" element={<Choose {...p}/>}/>
      <Route path="/painting" element={<Painting/>}/><Route path="/story" element={<Story/>}/><Route path="/drawing" element={<Drawing/>}/>
      <Route path="/gallery" element={<Gallery/>}/><Route path="/community" element={<Community/>}/><Route path="/profile" element={<Profile {...p}/>}/></Routes></main></>;
}
createRoot(document.getElementById('root')).render(<BrowserRouter><App/></BrowserRouter>);
