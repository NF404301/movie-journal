let libraryView = 'timeline';
try { libraryView = localStorage.getItem('journal-view') || 'timeline'; } catch {}
let pageLimit = 36;
let displayedDay;
function historyOrder(a,b) {
  return b.date.localeCompare(a.date) || String(b.created_at||'').localeCompare(String(a.created_at||'')) || b.id.localeCompare(a.id);
}
function eventLink(r,label) {
  return '<button class="recent-item" data-event="'+escape(r.id)+'">'+poster(r)+'<span><strong>'+escape(label||r.title)+'</strong><small>'+escape([r.date||'日期未知',r.method,people(r),locationText(r)].filter(Boolean).join(' · '))+'</small></span></button>';
}
function renderLibrary(filtered) {
  renderHomeCalendar();
  if($('#work').open)openWork($('#work').dataset.id);
  const active=records.filter(r=>!r.deleted_at).sort(historyOrder);
  const today=new Date().toLocaleDateString('sv-SE');
  const year=today.slice(0,4);
  const metrics=[['all','累计观影',active.length],['year','今年观影',active.filter(r=>r.date.startsWith(year)).length],['cinema','影院观影',active.filter(r=>r.method==='影院').length]];
  $('#metrics').title='累计按实际观看场次计算，重温另计一场。今年按观影年份统计，影院仅计观看方式为影院的记录。';
  $('#metrics').innerHTML=metrics.map(([id,label,n])=>'<button data-metric="'+id+'"><strong>'+n+'</strong>'+label+'</button>').join('');
  $('#recent').innerHTML=active.length ? eventLink(active[0]) : '<p>还没有观影记录</p>';
  renderDailyMemory(active,today);
  renderHomeGroups(active);
  const wall=libraryView==='wall' && !managing;
  $('#wall').hidden=!wall;
  $('#timeline').hidden=wall && filtered.length>0;
  $('#switch-view').textContent=wall?'时间线':'海报墙';
  $('#switch-view').setAttribute('aria-label',wall?'切换到时间线':'切换到海报墙');
  $('#switch-view').disabled=managing;
  const grouped=new Map(), totals=new Map();
  for(const r of active){const id=JournalArchive.movieId(r);totals.set(id,(totals.get(id)||0)+1);}
  for(const r of filtered){const id=JournalArchive.movieId(r);if(!grouped.has(id))grouped.set(id,[]);grouped.get(id).push(r);}
  $('#wall').innerHTML=wall?[...grouped].slice(0,pageLimit).map(([id,rows])=>{
    const r=rows[0],total=totals.get(id);
    return '<button class="work-card" data-work="'+escape(id)+'">'+poster(r)+'<strong>'+escape(r.title)+'</strong><small>'+escape(r.date||'日期未知')+' · '+(total===rows.length?total+' 场':'匹配 '+rows.length+' / 共 '+total+' 场')+'</small></button>';
  }).join(''):'';
  $('#more-items').hidden=(wall?grouped.size:filtered.length)<=pageLimit;
}
function openWork(id){
  const rows=records.filter(r=>!r.deleted_at && JournalArchive.movieId(r)===id).sort(historyOrder);
  const r=rows[0];if(!r){if($('#work').open)$('#work').close();return;}
  const known=rows.filter(row=>row.date);
  $('#work-content').innerHTML='<div class="dialog-heading"><h2>'+escape(r.title)+'</h2><button data-close aria-label="关闭">×</button></div><div class="detail-top">'+poster(r)+'<div>'+escape([r.originalTitle,r.year,r.kind,r.director,...(r.genres||[])].filter(Boolean).join(' · '))+'</div></div>'+overviewMarkup(r)+workFacts(r)+manualMetadataControl(r)+'<p>共 '+rows.length+' 场'+(known.length?' · 首次 '+escape(known.at(-1).date)+' · 最近 '+escape(known[0].date):'')+'</p><button class="primary" data-rewatch="'+escape(r.id)+'">再看一次</button><h3>'+(rows.length>1?'重温历程':'观影记录')+'</h3>'+rows.map((v,i)=>eventLink(v,'第 '+(rows.length-i)+' 场 · '+(v.rating==null?'未评分':v.rating+'/5 分'))+'<p>'+escape([locationText(v),v.memory||v.review].filter(Boolean).join(' · '))+'</p>').join('');
  $('#work').dataset.id=id;
  if(!$('#work').open)$('#work').showModal();
}
document.addEventListener('click',event=>{
  const b=event.target.closest('button');if(!b)return;
  if(b.id==='switch-view'){libraryView=libraryView==='wall'?'timeline':'wall';try{localStorage.setItem('journal-view',libraryView);}catch{} render();}
  if(b.id==='more-items'){pageLimit+=36;render();}
  if(b.dataset.work)openWork(b.dataset.work);
  if(b.dataset.event)showDetail(b.dataset.event);
  if(b.dataset.rewatch){
    const r=records.find(row=>row.id===b.dataset.rewatch);if(!r)return;

    $('#work').close();showEditor();
    selectedMovie={...r,movie_id:JournalArchive.movieId(r)};$('#record-form').elements.kind.value=r.kind||'电影';$('#movie-title').value=r.title;renderSelected();
  }
  if(b.dataset.metric){
    query='';$('#search').value='';filter=b.dataset.metric==='cinema'?'影院':'全部';$('#year-filter').value=b.dataset.metric==='year'?new Date().getFullYear():'';
    $('#rating-filter').value='';selectedKind='';selection.clear();render();location.hash='library';
  }
});

function renderDailyMemory(active,today) {
  displayedDay=today;
  const card=$('#memories');
  if(!active.length){
    card.innerHTML='<h2 id="daily-title">记下第一场观影</h2><p>看了哪部电影？那天和谁在一起？</p><button class="primary" data-action="new">记一场</button>';
    return;
  }
  const anniversary=active.filter(r=>r.date.length===10 && r.date<today && r.date.slice(5)===today.slice(5));
  const candidates=anniversary.length ? anniversary : active;
  const written=candidates.filter(r=>(r.memory||r.review||'').trim());
  const pool=written.length ? written : candidates;
  const day=Math.floor(Date.parse(today)/86400000);
  let chosen=pool[day%pool.length];
  try {
    const saved=JSON.parse(localStorage.getItem('journal-daily-pick'));
    if(saved?.day===today) chosen=pool.find(r=>r.id===saved.id)||chosen;
    localStorage.setItem('journal-daily-pick',JSON.stringify({day:today,id:chosen.id}));
  } catch {}
  const meta=[chosen.date,people(chosen),locationText(chosen)].filter(Boolean).join(' · ');
  const words=chosen.memory||chosen.review;
  card.innerHTML='<h2 id="daily-title">'+(anniversary.length?'那年今日':'每日回忆')+'</h2>'+
    '<button class="daily-story" data-event="'+escape(chosen.id)+'"><span>'+
    (words?'<span class="daily-quote">'+escape(words)+'</span>':'')+
    '<strong>《'+escape(chosen.title)+'》</strong><small>'+escape(meta)+'</small></span>'+poster(chosen)+'</button>'+
    '<button class="secondary" data-append="'+escape(chosen.id)+'">补一句</button>';
}

function renderHomeGroups(active) {
  const links=[];
  for(const peopleTab of [true,false]){
    const groups=[...browseGroups(active,peopleTab)].sort((a,b)=>b[1].rows.length-a[1].rows.length);
    if(!groups.length)continue;
    const [key,group]=groups[0];
    const title=peopleTab?'一起看过的人':'去过的地点';
    const label=(peopleTab?'和':'在')+group.name+(peopleTab?'一起看过的':'看过的')+group.rows.length+'场';
    links.push('<button data-open-tab="'+title+'" data-group-key="'+escape(key)+'">'+escape(label)+'</button>');
  }
  $('#home-groups').hidden=!links.length;
  $('#home-groups').innerHTML=links.join('');
}

function updateLibraryRoute() {
  const library=location.hash==='#library';
  $('#dashboard').hidden=library;
  $('#library-page').hidden=!library;
  for(const [item,selected] of [[$('#library-nav'),library],[$('.bottom-nav [data-action="home"]'),!library]]){
    item.classList.toggle('selected',selected);
    if(selected)item.setAttribute('aria-current','page');else item.removeAttribute('aria-current');
  }
  if(library)$('#library').focus({preventScroll:true});
  window.scrollTo(0,0);
}
window.addEventListener('hashchange',updateLibraryRoute);
window.addEventListener('pageshow',updateLibraryRoute);
document.addEventListener('visibilitychange',()=>{
  if(!document.hidden && displayedDay && displayedDay!==new Date().toLocaleDateString('sv-SE'))render();
});

document.addEventListener('click',event=>{
  const button=event.target.closest('[data-append]');
  if(!button)return;
  const row=records.find(r=>r.id===button.dataset.append && !r.deleted_at);
  if(!row)return;
  const form=$('#append-form');
  form.reset();
  form.dataset.id=row.id;
  $('#append-label').textContent='写给《'+row.title+'》的一句话';
  $('#append-status').textContent='';
  $('#append-memory').showModal();
});
document.querySelector('#append-form').addEventListener('submit',async event=>{
  event.preventDefault();
  const form=event.currentTarget, submit=form.querySelector('[type=submit]');
  const row=records.find(r=>r.id===form.dataset.id && !r.deleted_at);
  const note=form.elements.note.value.trim();
  if(!row || !note){$('#append-status').textContent=row?'请先写下一句话。':'这条回忆已移除。';return;}
  const memory=[row.memory,note].filter(Boolean).join('\n\n');
  if(memory.length>5000){$('#append-status').textContent='追加后超过 5000 字，请缩短文字。';return;}
  const updated={...row,memory,updated_at:new Date().toISOString()};
  submit.disabled=true;
  try {
    if(await persist(records.map(r=>r.id===row.id?updated:r),{record:updated,previousId:row.id})){
      $('#append-memory').close();render();toast('已追加到这段回忆');
    }else $('#append-status').textContent='尚未保存，请保留文字并重试。';
  }finally{submit.disabled=false;}
});
