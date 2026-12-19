'use strict';
const $=s=>document.querySelector(s), all=s=>Array.from(document.querySelectorAll(s));
const {pages,posts,media}=kit;
const pad=n=>String(n).padStart(2,'0');
function reveal(el){el.classList.remove('settle');void el.offsetWidth;el.classList.add('settle')}
const talk=$('#talk'), movie=$('#movie');
let page=0, active, startX, startY, timeout;
const ticks=pages.map((p,i)=>{
 const b=document.createElement('button');
 b.title=pad(i+1)+' / '+p.title;
 b.setAttribute('aria-label',b.title);
 b.onclick=()=>slide(i);
 $('#ticks').append(b);
 return b;
});
function slide(i){
 page=Math.min(Math.max(i,0),pages.length-1);
 const current=pages[page],img=$('#slide');
 img.src='ui/slides/'+(page+1)+'.png';img.alt=current.alt;
 $('#page').textContent=pad(page+1);$('#slide-title').textContent=current.title;
 $('#notes').textContent=current.notes;
 $('#prev').disabled=page===0;$('#next').disabled=page===pages.length-1;
 $('#launch').hidden=$('#first').hidden=page!==pages.length-1;
 $('#source').hidden=page!==0&&page!==pages.length-1;
 $('#source').classList.toggle('last',page===pages.length-1);
 $('#introplay').hidden=page!==0;
 ticks.forEach((b,n)=>{b.classList.toggle('past',n<page);b.setAttribute('aria-pressed',n===page)});
 reveal(img);
}
$('#prev').onclick=()=>slide(page-1);
$('#next').onclick=()=>slide(page+1);
$('#screen').addEventListener('touchstart',e=>{startX=e.touches[0].clientX;startY=e.touches[0].clientY},{passive:true});
$('#screen').addEventListener('touchend',e=>{
 const dx=e.changedTouches[0].clientX-startX,dy=e.changedTouches[0].clientY-startY;
 if(Math.abs(dx)>45&&Math.abs(dx)>Math.abs(dy)*1.6)slide(page+(dx>0?-1:1));
},{passive:true});
$('#notes-btn').onclick=()=>{
 const notes=$('#speaker');notes.hidden=!notes.hidden;
 $('#notes-btn').setAttribute('aria-expanded',!notes.hidden);
 if(!notes.hidden)notes.scrollIntoView({block:'nearest'});
};
function syncFull(){
 const enlarged=document.fullscreenElement===talk||talk.classList.contains('enlarge');
 $('#expand').setAttribute('aria-label',enlarged?'Выйти из полноэкранного режима':'На весь экран');
 $('#expand').title=$('#expand').getAttribute('aria-label')+' (F)';
}
document.onfullscreenchange=syncFull;
$('#expand').onclick=async()=>{
 if(document.fullscreenElement)await document.exitFullscreen();
 else if(talk.classList.contains('enlarge'))talk.classList.remove('enlarge');
 else try{await talk.requestFullscreen()}catch{talk.classList.add('enlarge')}
 syncFull();
};
$('#introplay').onclick=$('#video').onclick=()=>{
 $('#asset video')?.pause();
 talk.append(movie);movie.showModal();
 const v=$('#movie video');v.currentTime=0;v.play().catch(()=>{});
};
$('#close').onclick=()=>movie.close();
movie.addEventListener('click',e=>{if(e.target===movie)movie.close()});
movie.onclose=()=>$('#movie video').pause();
document.addEventListener('keydown',e=>{
 if(movie.open||e.metaKey||e.ctrlKey||e.altKey)return;
 if(e.key==='Escape'&&talk.classList.contains('enlarge')){$('#expand').click();return}
 if(!document.fullscreenElement&&!talk.classList.contains('enlarge')&&talk.getBoundingClientRect().bottom<innerHeight*.3)return;
 const delta={ArrowLeft:-1,ArrowRight:1,PageDown:1,PageUp:-1}[e.key];
 if(delta){e.preventDefault();slide(page+delta)}
 if(e.code==='KeyN')$('#notes-btn').click();
 if(e.code==='KeyF')$('#expand').click();
});
function choices(node,rows,select){
 const buttons=rows.map(([title,detail],i)=>{
   const b=document.createElement('button');
   b.className='choice';
   b.innerHTML='<span class="count">'+pad(i+1)+'</span><strong></strong>'+(detail?'<small></small>':'');
   b.querySelector('strong').textContent=title;
   if(detail)b.querySelector('small').textContent=detail;
   b.onclick=()=>{
     buttons.forEach(btn=>btn.setAttribute('aria-pressed',btn===b));
     if(node.scrollWidth>node.clientWidth)node.scrollLeft+=b.getBoundingClientRect().left-node.getBoundingClientRect().left-10;
     select(i);
   };
   return b;
 });
 node.replaceChildren(...buttons);
 buttons[0].click();
}
function markdown(box,text){
 const lines=text.split('\n');
 for(let n=0;n<lines.length;n++){
   let line=lines[n];if(!line)continue;
   if(line.startsWith('```')){
    const pre=document.createElement('pre'),source=[];
    while(++n<lines.length&&!lines[n].startsWith('```'))source.push(lines[n]);
    pre.textContent=source.join('\n');box.append(pre);continue;
   }
   const block=document.createElement(line.startsWith('# ')?'h3':line.startsWith('## ')?'h4':'p');
   line=line.replace(/^##? /,'').replace(/^- /,'• ');
   let start=0;
   for(const m of line.matchAll(/\[([^\]]+)\]\((https:\/\/[^)]+)\)|`([^`]+)`|\*\*([^*]+)\*\*/g)){
    block.append(line.slice(start,m.index));
    const el=document.createElement(m[2]?'a':m[3]?'code':'strong');
    el.textContent=m[1]||m[3]||m[4];
    if(m[2]){el.href=m[2];el.rel='noopener';el.target='_blank'}
    block.append(el);start=m.index+m[0].length;
   }
   block.append(line.slice(start));box.append(block);
 }
}
function post(p){
 active=p;
 const box=$('#draft-body'),type=p.slug.endsWith('.md')?'MD':'TXT';
 $('#info').textContent=p.lang+' / '+Array.from(p.body).length+' зн.';
 $('#save').textContent=type+' ↓';$('#save').href=p.slug;
 $('#save').setAttribute('aria-label','Скачать '+type);
 box.lang=p.lang.toLowerCase();box.replaceChildren();
 box.classList.toggle('markdown',type==='MD');
 if(type==='MD')markdown(box,p.body);
 else for(const part of p.body.split(/(https:\/\/[^\s)]+)/g)){
   if(!part.startsWith('https://')){box.append(part);continue}
   const a=document.createElement('a');a.textContent=a.href=part;a.target='_blank';a.rel='noopener';box.append(a);
 }
 box.scrollTop=0;reveal(box);
 $('#attach').hidden=p.media===null;
 if(p.media!==null){
  const file=media[p.media].file;
  $('#attach').href=media[p.media].url;$('#attach').download=file;$('#attach').textContent='↓  '+file;
 }
 $('#tip').textContent=p.tip;
}
function choose(key){
 const about=key==='about';
 all('[data-list]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.list===key));
 $('#timing').textContent=about?'Анонсы от автора на русском и английском. В статье для Хабра есть решение первой ночи Checkout.':'Две ночи Ledger, вызов другу и интервью на 15 минут. В описании релиза собраны ссылки на все три новинки.';
 const list=posts.filter(p=>p.slug.startsWith(key+'/'));
 choices($('#channels'),list.map(p=>[p.channel,p.topic+' · '+p.lang]),i=>post(list[i]));
}
all('[data-list]').forEach(b=>b.onclick=()=>choose(b.dataset.list));
function message(text){
 clearTimeout(timeout);$('#message').textContent=text;
 timeout=setTimeout(()=>$('#message').textContent='',2600);
}
$('#copy').onclick=async()=>{
 const body=active.body;
 try{await navigator.clipboard.writeText(body);message('Текст скопирован')}
 catch{
  const field=document.createElement('textarea');
  field.value=body;field.readOnly=true;field.style.cssText='position:fixed;top:0;left:0;opacity:0';
  document.body.append(field);field.focus({preventScroll:true});field.select();
  let ok=false;
  try{ok=document.execCommand('copy')}catch{}
  field.remove();$('#copy').focus({preventScroll:true});
  if(ok){message('Текст скопирован');return}
  if(active.slug.endsWith('.md')){message('Для копирования Markdown скачайте файл MD');return}
  const range=document.createRange();range.selectNodeContents($('#draft-body'));
  const selection=getSelection();selection.removeAllRanges();selection.addRange(range);

  message('Текст выделен. Нажмите ⌘C или Ctrl+C');
 }
};
function view(i){
 const item=media[i],video=item.file.endsWith('.mp4');
 const asset=document.createElement(video?'video':'img');
 if(video){asset.controls=true;asset.playsInline=true;asset.muted=true;asset.preload='auto';asset.setAttribute('aria-label',item.name)}
 else asset.alt=item.alt;
 asset.src=item.url;
 $('#asset video')?.pause();$('#asset').replaceChildren(asset);
 $('#format').textContent=item.info;$('#download').href=asset.src;$('#download').download=item.file;reveal(asset);
}
choose('about');slide(0);choices($('#files'),media.map(m=>[m.name]),view);
function section(){
 const hash=['media','posts'].find(id=>$('#'+id).getBoundingClientRect().top<innerHeight*.36)||'top';
 all('nav a').forEach(a=>{if(a.hash==='#'+hash)a.setAttribute('aria-current','location');else a.removeAttribute('aria-current')});
}
addEventListener('scroll',section,{passive:true});section();
