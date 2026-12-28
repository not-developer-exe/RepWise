import { readFile, writeFile } from 'node:fs/promises';
const appPath='src/App.jsx', serverPath='server/app.js';
let app=await readFile(appPath,'utf8'), server=await readFile(serverPath,'utf8');
const marker='JARVIS_SOCIAL_CARD_THEMES_AND_SET_EDITOR';
if(!app.includes(marker)){
const themes=[
{id:'obsidian',name:'Obsidian Lime',note:'Signature dark',style:'dark',palette:{bg:'#080d0a',bg2:'#172019',panel:'#141e16',panelAlt:'#1d2a1f',border:'#354733',accent:'#c4f05d',white:'#f4f6ef',muted:'#a4b09f',soft:'#d2dacb',ink:'#111a12',glow:'rgba(196,240,93,.18)'}},
{id:'editorial',name:'Editorial Mono',note:'Magazine clean',style:'editorial',palette:{bg:'#e9e3d8',bg2:'#fffdf8',panel:'#f8f4ec',panelAlt:'#e7e0d4',border:'#d2c9ba',accent:'#b34d32',white:'#25221f',muted:'#756f66',soft:'#4f4a44',ink:'#fffaf1',glow:'rgba(179,77,50,.12)'}},
{id:'electric',name:'Electric Blue',note:'High contrast',style:'neon',palette:{bg:'#07101f',bg2:'#102b50',panel:'#10213a',panelAlt:'#142d4b',border:'#24496e',accent:'#52b8ff',white:'#f1f8ff',muted:'#9bb7d0',soft:'#c9deef',ink:'#07101f',glow:'rgba(82,184,255,.2)'}},
{id:'ember',name:'Ember Rush',note:'Warm intensity',style:'sunset',palette:{bg:'#180d0a',bg2:'#3a1b12',panel:'#291710',panelAlt:'#3a2117',border:'#68402d',accent:'#ff9b55',white:'#fff4e9',muted:'#c8a18b',soft:'#e8c9b5',ink:'#21100b',glow:'rgba(255,133,69,.2)'}},
{id:'emerald',name:'Emerald Luxe',note:'Premium green',style:'dark',palette:{bg:'#06140f',bg2:'#103328',panel:'#10251e',panelAlt:'#17372b',border:'#2d5d49',accent:'#55d6a3',white:'#effcf5',muted:'#9cbcaf',soft:'#c8e5d5',ink:'#082016',glow:'rgba(85,214,163,.17)'}},
{id:'violet',name:'Violet Pulse',note:'Modern energy',style:'neon',palette:{bg:'#100b1d',bg2:'#2b1746',panel:'#211534',panelAlt:'#302047',border:'#563a75',accent:'#c39aff',white:'#faf5ff',muted:'#b6a3cb',soft:'#e0d0f0',ink:'#1b102b',glow:'rgba(195,154,255,.2)'}},
{id:'sandstone',name:'Sandstone',note:'Quiet confidence',style:'editorial',palette:{bg:'#e8d8c2',bg2:'#fff5e7',panel:'#f5e8d7',panelAlt:'#e9d6bd',border:'#d3b99b',accent:'#a85f37',white:'#2e241c',muted:'#806c5a',soft:'#594637',ink:'#fff1df',glow:'rgba(168,95,55,.13)'}},
{id:'crimson',name:'Crimson Edge',note:'Bold and focused',style:'dark',palette:{bg:'#12080d',bg2:'#35101c',panel:'#24101a',panelAlt:'#351522',border:'#653043',accent:'#ff647d',white:'#fff2f4',muted:'#c5a0a8',soft:'#e8c6cd',ink:'#260d15',glow:'rgba(255,100,125,.18)'}},
{id:'arctic',name:'Arctic Minimal',note:'Fresh and precise',style:'minimal',palette:{bg:'#dceaf1',bg2:'#f8fcff',panel:'#f1f8fb',panelAlt:'#e1edf3',border:'#c2d7e2',accent:'#1677a8',white:'#172d3a',muted:'#647e8c',soft:'#385363',ink:'#f5fbff',glow:'rgba(22,119,168,.12)'}},
{id:'neon',name:'Neon Circuit',note:'Night mode tech',style:'neon',palette:{bg:'#050b12',bg2:'#101d29',panel:'#0d1822',panelAlt:'#142431',border:'#24414d',accent:'#45f0dc',white:'#edfffd',muted:'#8eb7b5',soft:'#c0e8e4',ink:'#061412',glow:'rgba(69,240,220,.2)'}}
];
const helper='async function buildWorkoutShareCard(workout) {';
if(!app.includes(helper))throw new Error('Social card renderer missing');
app=app.replace(helper, "const WORKOUT_CARD_THEMES = " + JSON.stringify(themes) + ";\n\nasync function buildWorkoutShareCard(workout, themeId = 'obsidian') {");
const oldPalette="  const P = { bg:'#0b100c', panel:'#141e16', panelAlt:'#19251b', border:'#304031', lime:'#c4f05d', white:'#f2f6ed', muted:'#9dab97', soft:'#c3cdbf' };";
if(!app.includes(oldPalette))throw new Error('Card palette anchor missing');
app=app.replace(oldPalette,"  const selectedTheme = WORKOUT_CARD_THEMES.find((item) => item.id === themeId) || WORKOUT_CARD_THEMES[0];\n  const P = selectedTheme.palette;");
app=app.replace("bg.addColorStop(0,'#111a12');bg.addColorStop(.55,P.bg);bg.addColorStop(1,'#101910');","bg.addColorStop(0,P.bg2);bg.addColorStop(.55,P.bg);bg.addColorStop(1,P.bg2);");
app=app.replace("glow.addColorStop(0,'rgba(196,240,93,.15)');glow.addColorStop(1,'rgba(196,240,93,0)');","glow.addColorStop(0,P.glow);glow.addColorStop(1,'rgba(0,0,0,0)');");
app=app.replace("  rounded(54,54,972,1242,34,null,P.border);",[
"  if(selectedTheme.style==='neon'){ctx.save();ctx.strokeStyle=P.accent+'22';ctx.lineWidth=1;for(let x=54;x<width;x+=54){ctx.beginPath();ctx.moveTo(x,54);ctx.lineTo(x,height-54);ctx.stroke();}for(let y=54;y<height;y+=54){ctx.beginPath();ctx.moveTo(54,y);ctx.lineTo(width-54,y);ctx.stroke();}ctx.restore();}",
"  else if(selectedTheme.style==='sunset'){const band=ctx.createLinearGradient(0,0,width,420);band.addColorStop(0,P.glow);band.addColorStop(1,'rgba(0,0,0,0)');ctx.fillStyle=band;ctx.fillRect(0,0,width,420);}",
"  else if(selectedTheme.style==='editorial'){ctx.fillStyle='rgba(0,0,0,.035)';ctx.fillRect(0,0,width,310);ctx.fillStyle=P.accent;ctx.fillRect(86,202,76,5);}",
"  rounded(54,54,972,1242,34,null,P.border);"
].join('\n'));
app=app.replace("rounded(84,88,68,68,20,P.lime);text('J',106,137,44,'#172013',800);","rounded(84,88,68,68,20,P.accent);text('J',106,137,44,P.ink,800);");
app=app.replaceAll('P.lime','P.accent').replaceAll("'#3b4e32'",'P.border').replaceAll("'#26351e'",'P.panelAlt').replaceAll("'#1c2a1a','#465b35'",'P.panelAlt,P.border');

const oldSig='function WorkoutHistoryPage({workouts,selectedWorkoutId,onSelectWorkout,onNavigate}) {';
if(!app.includes(oldSig))throw new Error('WorkoutHistoryPage signature missing');
app=app.replace(oldSig,'function WorkoutHistoryPage({workouts,selectedWorkoutId,onSelectWorkout,onNavigate,token,api,onRefresh,flash}) {');
const stateAnchor="  const [shareFeedback,setShareFeedback]=useState('');";
if(!app.includes(stateAnchor))throw new Error('Share state anchor missing');
app=app.replace(stateAnchor,stateAnchor+"\n  const [themeStudioOpen,setThemeStudioOpen]=useState(false);\n  const [selectedCardTheme,setSelectedCardTheme]=useState('obsidian');\n  const [editingSet,setEditingSet]=useState(null);\n  const [savingSet,setSavingSet]=useState(false);");

const handler="  const handleShareWorkout=async(format='pdf')=>{";
if(!app.includes(handler))throw new Error('Share handler missing');
const editHandlers=[
"  const beginSetEdit=(exerciseIndex,setIndex,set)=>setEditingSet({exerciseIndex,setIndex,draft:{setType:set.setType||'Working',weight:String(set.weight??0),reps:String(set.reps??0),rpe:set.rpe==null?'':String(set.rpe),completed:set.completed===true}});",
"  const updateSetDraft=(patch)=>setEditingSet(current=>current?({...current,draft:{...current.draft,...patch}}):current);",
"  const saveSetEdit=async()=>{",
"    if(!selectedWorkout||!editingSet||savingSet)return;",
"    const draft=editingSet.draft,weight=Number(draft.weight),reps=Number(draft.reps),rpe=draft.rpe===''?null:Number(draft.rpe);",
"    if(!Number.isFinite(weight)||weight<0||weight>2000||!Number.isInteger(reps)||reps<0||reps>1000||(rpe!==null&&(!Number.isFinite(rpe)||rpe<1||rpe>10))||(draft.completed&&reps<1)){flash('Check the set values. Reps must be a whole number and RPE must be between 1 and 10.');return;}",
"    setSavingSet(true);try{await api('/workouts/sets',token,{method:'PATCH',body:JSON.stringify({workoutId:selectedWorkout._id,exerciseIndex:editingSet.exerciseIndex,setIndex:editingSet.setIndex,set:{setType:draft.setType,weight,reps,rpe,completed:Boolean(draft.completed)}})});await onRefresh();setEditingSet(null);flash('Workout set updated.');}catch(error){flash(error?.message||'Could not update this set.');}finally{setSavingSet(false);}",
"  };",""
].join('\n');
app=app.replace(handler,editHandlers+handler).replace(handler,"  const handleShareWorkout=async(format='pdf',themeId=selectedCardTheme)=>{");
app=app.replace("await buildWorkoutShareCard(selectedWorkout)","await buildWorkoutShareCard(selectedWorkout,themeId)");
app=app.replace("setSharingWorkout(true);setShareStudioOpen(false);setShareFeedback('');","setSharingWorkout(true);setShareStudioOpen(false);setThemeStudioOpen(false);setShareFeedback('');");

const oldSocial='<button type="button" className="workout-share-option" onClick={()=>handleShareWorkout(\'image\')} disabled={sharingWorkout}>';
if(!app.includes(oldSocial))throw new Error('Social card chooser missing');
app=app.replace(oldSocial,'<button type="button" className="workout-share-option" onClick={()=>{setShareStudioOpen(false);setThemeStudioOpen(true);}} disabled={sharingWorkout}>');

const modalAnchor='        {shareFeedback && <p className="workout-share-feedback" role="status">{shareFeedback}</p>}';
if(!app.includes(modalAnchor))throw new Error('Share modal anchor missing');
const themeModal=[
'        {themeStudioOpen && <div className="workout-share-overlay" onClick={()=>setThemeStudioOpen(false)}>',
'          <div className="workout-share-dialog workout-theme-dialog" role="dialog" aria-modal="true" aria-labelledby="workout-theme-title" onClick={(event)=>event.stopPropagation()}>',
'            <div className="workout-share-dialog-head"><div><span className="eyebrow muted">SOCIAL CARD STUDIO · 4:5</span><h3 id="workout-theme-title">Choose your look</h3><p>Ten polished designs. Your workout, your style.</p></div><button type="button" className="workout-share-close" aria-label="Close theme picker" onClick={()=>setThemeStudioOpen(false)}>×</button></div>',
'            <div className="workout-theme-grid">',
'              {WORKOUT_CARD_THEMES.map(theme=><button type="button" key={theme.id} className={\'workout-theme-choice \'+(selectedCardTheme===theme.id?\'selected\':\'\')} aria-pressed={selectedCardTheme===theme.id} onClick={()=>setSelectedCardTheme(theme.id)}>',
'                <span className="workout-theme-preview" style={{background:\'linear-gradient(145deg,\'+theme.palette.bg2+\',\'+theme.palette.bg+\')\',color:theme.palette.white,borderColor:theme.palette.border}}><span className="workout-theme-preview-brand" style={{background:theme.palette.accent,color:theme.palette.ink}}>J</span><span className="workout-theme-preview-copy"><strong>YOUR SESSION</strong><small>TRAIN WITH INTENT</small></span><span className="workout-theme-preview-bars"><i style={{background:theme.palette.accent}}/><i style={{background:theme.palette.accent,opacity:.55}}/><i style={{background:theme.palette.accent,opacity:.28}}/></span></span>',
'                <span className="workout-theme-choice-meta"><strong>{theme.name}</strong><small>{theme.note}</small></span><span className="workout-theme-selected-mark">{selectedCardTheme===theme.id?\'✓\':\'\'}</span>',
'              </button>)}',
'            </div>',
'            <div className="workout-share-dialog-foot"><button type="button" onClick={()=>{setThemeStudioOpen(false);setShareStudioOpen(true);}}>Back</button><button type="button" className="workout-theme-create" onClick={()=>handleShareWorkout(\'image\',selectedCardTheme)} disabled={sharingWorkout}>{sharingWorkout?\'Creating…\':\'Create social card →\'}</button></div>',
'          </div>',
'        </div>}'
].join('\n');
app=app.replace(modalAnchor,themeModal+'\n'+modalAnchor);

const tableHeading='<span>Volume</span></div>';
if(!app.includes(tableHeading))throw new Error('Set table heading missing');
app=app.replace(tableHeading,'<span>Volume</span><span>Action</span></div>');
const oldRow="<span>{set.completed !== false ? workoutWeightText((Number(set.weight)||0)*(Number(set.reps)||0))+' kg' : '—'}</span>\n            </div>)}";
const newRow="<span>{set.completed !== false ? workoutWeightText((Number(set.weight)||0)*(Number(set.reps)||0))+' kg' : '—'}</span><span><button type=\"button\" className=\"history-set-edit\" onClick={()=>beginSetEdit(exerciseIndex,setIndex,set)} aria-label={'Edit set '+(setIndex+1)+' of '+exercise.name}>Edit</button></span>\n            </div>)}";
if(!app.includes(oldRow))throw new Error('Set row markup missing');
app=app.replace(oldRow,newRow);

const editModal=[
'        {editingSet && <div className="workout-share-overlay" onClick={()=>!savingSet&&setEditingSet(null)}>',
'          <div className="workout-share-dialog workout-set-edit-dialog" role="dialog" aria-modal="true" aria-labelledby="edit-workout-set-title" onClick={(event)=>event.stopPropagation()}>',
'            <div className="workout-share-dialog-head"><div><span className="eyebrow muted">WORKOUT CORRECTION</span><h3 id="edit-workout-set-title">Edit set {editingSet.setIndex+1}</h3><p>{selectedWorkout?.exercises?.[editingSet.exerciseIndex]?.name || "Exercise"}</p></div><button type="button" className="workout-share-close" aria-label="Close edit set" onClick={()=>!savingSet&&setEditingSet(null)}>×</button></div>',
'            <div className="workout-set-edit-grid"><label>Weight (kg)<input type="number" min="0" max="2000" step="0.5" value={editingSet.draft.weight} onChange={event=>updateSetDraft({weight:event.target.value})}/></label><label>Reps<input type="number" min="0" max="1000" step="1" value={editingSet.draft.reps} onChange={event=>updateSetDraft({reps:event.target.value})}/></label><label>RPE (optional)<input type="number" min="1" max="10" step="0.5" value={editingSet.draft.rpe} onChange={event=>updateSetDraft({rpe:event.target.value})} placeholder="1–10"/></label><label>Set type<select value={editingSet.draft.setType} onChange={event=>updateSetDraft({setType:event.target.value})}>{[\'Warm-up\',\'Working\',\'Back-off\',\'Drop\',\'Failure\',\'AMRAP\'].map(type=><option key={type} value={type}>{type}</option>)}</select></label></div>',
'            <label className="workout-set-complete-toggle"><input type="checkbox" checked={Boolean(editingSet.draft.completed)} onChange={event=>updateSetDraft({completed:event.target.checked})}/><span><strong>Mark this set as completed</strong><small>Use this when you performed the set but forgot to tap Done.</small></span></label>',
'            <div className="workout-share-dialog-foot"><button type="button" onClick={()=>setEditingSet(null)} disabled={savingSet}>Cancel</button><button type="button" className="workout-theme-create" onClick={saveSetEdit} disabled={savingSet}>{savingSet?\'Saving…\':\'Save correction\'}</button></div>',
'          </div>',
'        </div>}'
].join('\n');
app=app.replace(modalAnchor,editModal+'\n'+modalAnchor);

const oldCall='<WorkoutHistoryPage workouts={workouts} selectedWorkoutId={selectedHistoryWorkoutId} onSelectWorkout={setSelectedHistoryWorkoutId} onNavigate={navigate}/>';
if(!app.includes(oldCall))throw new Error('WorkoutHistoryPage mount missing');
app=app.replace(oldCall,'<WorkoutHistoryPage workouts={workouts} selectedWorkoutId={selectedHistoryWorkoutId} onSelectWorkout={setSelectedHistoryWorkoutId} onNavigate={navigate} token={token} api={api} onRefresh={refresh} flash={flash}/>');
app=app.replace('function WorkoutHistoryPage(','/* '+marker+' */\nfunction WorkoutHistoryPage(');
await writeFile(appPath,app,'utf8');

if(!server.includes('normalizeWorkoutSetEdit')){
const importAnchor="import { normalizeAiFoodItems } from '../nutrition/ai-estimate.js';";
if(!server.includes(importAnchor))throw new Error('Server import insertion point missing');
server=server.replace(importAnchor,importAnchor+"\nimport { normalizeWorkoutSetEdit } from '../training/workout-edit.js';");
}
const deleteRoute="app.delete('/api/workouts/:id', async (req, res) => {";
if(!server.includes(deleteRoute))throw new Error('Workout delete route insertion point missing');
const route=[
'// '+marker+': owner-scoped correction for a previously saved strength set.',
"app.patch('/api/workouts/sets', async (req, res) => {",
'  const exerciseIndex=Number(req.body?.exerciseIndex),setIndex=Number(req.body?.setIndex);',
"  if(!Number.isInteger(exerciseIndex)||exerciseIndex<0||!Number.isInteger(setIndex)||setIndex<0)return res.status(400).json({message:'Choose a valid exercise and set.'});",
  "  const workoutId=String(req.body?.workoutId||'');",
  "  if(!mongoose.isValidObjectId(workoutId))return res.status(400).json({message:'Choose a valid workout.'});",
  "  const workout=await Workout.findOne({_id:workoutId,user:req.user._id});",
"  if(!workout)return res.status(404).json({message:'Workout not found.'});",
'  const exercise=workout.exercises[exerciseIndex];',
"  if(!exercise||exercise.trackingMode==='cardio'||!exercise.sets?.[setIndex])return res.status(404).json({message:'Strength set not found.'});",
'  let normalized;try{normalized=normalizeWorkoutSetEdit(req.body?.set);}catch(error){return res.status(400).json({message:error.message||'+" 'Invalid set values.'"+'});}',
'  Object.assign(exercise.sets[setIndex],normalized);await workout.save();',
'  res.json({workout:{...workout.toObject(),volume:Math.round(volumeOf(workout))}});',
'});',''
].join('\n');
server=server.replace(deleteRoute,route+deleteRoute);
await writeFile(serverPath,server,'utf8');

let styles=await readFile('src/styles.css','utf8');
if(!styles.includes(marker)){
styles += [
'','/* '+marker+' */',
'.workout-theme-dialog{width:min(760px,100%);max-height:min(90vh,900px);overflow:auto}',
'.workout-theme-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:11px;max-height:58vh;overflow:auto;padding:2px 4px 4px 2px}',
'.workout-theme-choice{position:relative;display:flex;align-items:center;gap:12px;min-width:0;padding:10px;border:1px solid rgba(255,255,255,.1);border-radius:15px;background:rgba(255,255,255,.025);color:#f4f6ef;text-align:left;cursor:pointer;transition:border-color .18s ease,background .18s ease,transform .18s ease}',
'.workout-theme-choice:hover{transform:translateY(-1px);border-color:rgba(255,255,255,.3)}.workout-theme-choice.selected{border-color:var(--accent,#c4f05d);background:rgba(196,240,93,.075);box-shadow:0 0 0 1px rgba(196,240,93,.18)}',
'.workout-theme-preview{position:relative;display:flex;flex:0 0 76px;flex-direction:column;justify-content:space-between;width:76px;height:96px;padding:9px;border:1px solid;border-radius:9px;overflow:hidden}',
'.workout-theme-preview-brand{display:grid;place-items:center;width:19px;height:19px;border-radius:6px;font-size:12px;font-weight:900}.workout-theme-preview-copy{display:grid;gap:3px}.workout-theme-preview-copy strong{font-size:8px;letter-spacing:.08em}.workout-theme-preview-copy small{font-size:6px;opacity:.72;letter-spacing:.06em}',
'.workout-theme-preview-bars{display:flex;gap:3px;height:3px}.workout-theme-preview-bars i{display:block;width:33%;border-radius:4px}.workout-theme-choice-meta{display:grid;gap:5px;min-width:0;padding-right:12px}.workout-theme-choice-meta strong{font-size:12px;line-height:1.25}.workout-theme-choice-meta small{font-size:10px;color:#9dab97}.workout-theme-selected-mark{position:absolute;top:8px;right:10px;color:var(--accent,#c4f05d);font-size:14px;font-weight:900}',
'.workout-theme-create{border:1px solid rgba(196,240,93,.4);border-radius:10px;padding:10px 15px;background:linear-gradient(135deg,#c4f05d,#91bd36);color:#14200f;font-size:12px;font-weight:850;cursor:pointer}.workout-theme-create:disabled{opacity:.55;cursor:wait}',
'.history-set-row{grid-template-columns:34px 1fr .9fr .65fr .5fr .9fr .8fr 54px;min-width:760px}.history-set-edit{min-height:27px;padding:4px 8px;border:1px solid rgba(196,240,93,.22);border-radius:8px;background:rgba(196,240,93,.07);color:var(--accent,#c4f05d);font-size:10px;font-weight:750;cursor:pointer}.history-set-edit:hover{background:rgba(196,240,93,.15);border-color:rgba(196,240,93,.5)}',
'.workout-set-edit-dialog{width:min(500px,100%)}.workout-set-edit-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;margin:8px 0 18px}.workout-set-edit-grid label{display:grid;gap:6px;color:#a4b09f;font-size:11px;font-weight:650}.workout-set-edit-grid input,.workout-set-edit-grid select{width:100%;min-height:42px;padding:0 11px;border:1px solid #354733;border-radius:10px;background:#0e1710;color:#f4f6ef;font:inherit}',
'.workout-set-complete-toggle{display:flex;align-items:center;gap:11px;padding:13px;border:1px solid rgba(196,240,93,.18);border-radius:12px;background:rgba(196,240,93,.055);cursor:pointer}.workout-set-complete-toggle input{width:17px;height:17px;accent-color:#c4f05d}.workout-set-complete-toggle span{display:grid;gap:4px}.workout-set-complete-toggle strong{font-size:12px;color:#f4f6ef}.workout-set-complete-toggle small{font-size:10px;color:#9dab97}',
'@media(max-width:620px){.workout-theme-grid{grid-template-columns:1fr;max-height:52vh}.workout-theme-choice{padding:8px}.workout-theme-preview{width:68px;height:86px;flex-basis:68px}.workout-set-edit-grid{gap:9px}.workout-theme-dialog{max-height:88vh}}',''
].join('\n');
await writeFile('src/styles.css',styles,'utf8');
}
console.log('Applied 10 social-card themes and persistent historical set editing.');
}

