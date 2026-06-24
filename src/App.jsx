import { useState, useEffect, useMemo, useRef } from "react";
import { createClient } from '@supabase/supabase-js'
const supabase = createClient("https://qcoejvbfafnbnreaotsf.supabase.co","sb_publishable_nlaUoy0vuUlKyNW9vJI09g_lwnQKPhn")


const DAILY_CREW_RATE = 740; // $3,700 payroll ÷ 5 days
// Default expenses — editable in app Settings
const DEFAULT_EXPENSES = [
  { id:"payroll",   label:"Payroll",    amount:3700, period:"weekly"  },
  { id:"ironworld", label:"Ironworld",  amount:1552, period:"weekly"  },
  { id:"thumbtack", label:"Thumbtack",  amount:1500, period:"weekly"  },
  { id:"truck",     label:"Truck",      amount:985,  period:"monthly" },
  { id:"trailer",   label:"Trailer",    amount:126,  period:"monthly" },
  { id:"hotel",     label:"Hotel",      amount:70,   period:"weekly"  },
];
// Calculate weekly equivalent
function weeklyAmount(exp) {
  if(exp.period==="monthly") return Math.round(exp.amount * 12 / 52);
  return exp.amount;
}
const FIXED_WEEKLY_ITEMS = DEFAULT_EXPENSES;
const FIXED_WEEKLY = DEFAULT_EXPENSES.reduce((s,i)=>s+weeklyAmount(i), 0);
const FENCE_TYPES = [
  { id:"white_pvc",       label:"White PVC",      color:"#6B9E78" },
  { id:"tan_pvc",         label:"Tan PVC",         color:"#8B7355" },
  { id:"black_aluminum",  label:"Black Aluminum",  color:"#4A5568" },
  { id:"bronze_aluminum", label:"Bronze Aluminum", color:"#7B5E3C" },
  { id:"wood",            label:"Wood",            color:"#6B4F2E" },
  { id:"chain_link",      label:"Chain Link",      color:"#4A7C6F" },
  { id:"custom_china",    label:"Custom/China",    color:"#6B7FA8" },
];
const LEAD_SOURCES = [
  { id:"thumbtack",   label:"Thumbtack",        icon:"👍" },
  { id:"google",      label:"Google Organic",   icon:"🔍" },
  { id:"google_ads",  label:"Google Ads",       icon:"📢" },
  { id:"referral",    label:"Referral",         icon:"🤝" },
  { id:"repeat",      label:"Repeat Client",    icon:"⭐" },
  { id:"door_hanger", label:"Door Hanger/Flyer",icon:"🚪" },
  { id:"social",      label:"Instagram/Facebook",icon:"📱" },
  { id:"other",       label:"Other",            icon:"📌" },
];
const MATERIAL_UNITS = ["panels","linear ft","posts","gates (single)","gates (double)","bags concrete","rolls","pickets","rails","caps","hinges","latches","other"];
const TX_CATS = [
  { id:"revenue",    label:"Revenue",        icon:"💰", color:"#3D8B6B" },
  { id:"materials",  label:"Materials",      icon:"🪵", color:"#7A8B3D" },
  { id:"fuel",       label:"Fuel",           icon:"⛽", color:"#8B5A3D" },
  { id:"truck",      label:"Truck",          icon:"🚛", color:"#4A6B8B" },
  { id:"labor",      label:"Labor",          icon:"👷", color:"#5A6B4A" },
  { id:"commission", label:"Commission",     icon:"👔", color:"#6B5A8B" },
  { id:"permits",    label:"Permits",        icon:"🏛️", color:"#3D6B8B" },
  { id:"software",   label:"Software",       icon:"📱", color:"#5A6B5A" },
  { id:"equipment",  label:"Equipment",      icon:"🔧", color:"#6B6B3D" },
  { id:"office",     label:"Office",         icon:"🏠", color:"#3D7A6B" },
  { id:"unknown",    label:"Needs Category", icon:"❓", color:"#8B6B5A" },
];
const STATUS = {
  order_now:     { label:"ORDER NOW",   bg:"#C0392B", pri:0 },
  fill_labor:    { label:"FILL LABOR",  bg:"#8B7040", pri:1 },
  needs_costing: { label:"FILL LABOR",  bg:"#8B7040", pri:2 },
  upcoming:      { label:"COMING UP",   bg:"#8B7355", pri:3 },
  scheduled:     { label:"SCHEDULED",   bg:"#4A7C6F", pri:4 },
  purchased:     { label:"PURCHASED",   bg:"#3D8B6B", pri:5 },
  closed:        { label:"DONE",        bg:"#2D7A5A", pri:6 },
};

// Sage green palette
const P = {
  bg:      "#EEF4EF",   // very light sage
  bg2:     "#E4EDE5",   // slightly deeper
  card:    "#FFFFFF",
  card2:   "#F5FAF5",
  border:  "#C8DCC9",
  border2: "#B8CEB9",
  t1:      "#1A2E1C",   // dark forest
  t2:      "#4A6B4D",   // medium sage text
  t3:      "#7A9B7D",   // muted sage
  green:   "#2E7D52",   // primary green
  green2:  "#3D8B6B",   // accent green
  mint:    "#4CAF7A",   // bright mint
  sage:    "#7BAE82",   // soft sage
  red:     "#C0392B",   // alert red (kept muted)
  amber:   "#8B7040",   // warm amber
  hero1:   "#2D5A3D",   // hero gradient start
  hero2:   "#3D7A55",   // hero gradient end
};

const f$ = n => "$"+Math.abs(n||0).toLocaleString("en-US",{minimumFractionDigits:0,maximumFractionDigits:0});
const uid = () => Date.now().toString(36)+Math.random().toString(36).slice(2);
const today0 = () => new Date().toISOString().split("T")[0];
const dUntil = d => { if(!d) return null; const t=new Date(); t.setHours(0,0,0,0); return Math.ceil((new Date(d+"T12:00:00")-t)/86400000); };
const fmtD = s => s ? new Date(s+"T12:00:00").toLocaleDateString("en-US",{month:"short",day:"numeric"}) : "—";

function aStatus(j) {
  if(j.manualStatus) return j.manualStatus;
  const hasMat   = parseFloat(j.actualMaterialCost) > 0;
  const hasLabor = j.laborType==="sub" ? parseFloat(j.subAmount)>0 : parseFloat(j.crewDays)>0;
  // DONE: only when BOTH material AND labor are filled
  if(hasMat && hasLabor) return "closed";
  // FILL LABOR: material entered but labor missing
  if(hasMat && !hasLabor) return "fill_labor";
  // ORDER NOW: no material yet — check lead time and date
  if(j.fenceType==="custom_china"||j.leadTime==="order_now") return "order_now";
  const d=dUntil(j.installDate);
  if(d===null||d<=14) return "order_now";
  if(d<=28) return "upcoming";
  return "scheduled";
}
function labor(j) {
  const ex=parseFloat(j.extraLaborCost)||0;
  if(j.laborType==="sub") return (parseFloat(j.subAmount)||0)+ex;
  return (((parseFloat(j.crewDays)||0)*DAILY_CREW_RATE)+(parseFloat(j.crewAdjustment)||0))+ex;
}
function calcP(j) {
  const r=parseFloat(j.contractAmount)||0,c=r*((parseFloat(j.commissionRate)||10)/100),
    m=parseFloat(j.actualMaterialCost)||0,l=labor(j),o=parseFloat(j.otherCosts)||0;
  return {r,c,m,l,o,net:r-c-m-l-o};
}
function aggMat(jobs) {
  const t={};
  jobs.forEach(j=>(j.materials||[]).forEach(m=>{if(!m.item||!m.qty)return;const k=m.item+"|||"+m.unit;t[k]=(t[k]||0)+parseFloat(m.qty||0);}));
  return Object.entries(t).map(([k,qty])=>{const[item,unit]=k.split("|||");return{item,unit,qty};}).sort((a,b)=>a.item.localeCompare(b.item));
}

const inp = (x={}) => ({width:"100%",background:P.card2,border:"1.5px solid "+P.border,borderRadius:"12px",color:P.t1,padding:"12px 16px",fontSize:"15px",boxSizing:"border-box",outline:"none",...x});

function Toast({msg,onDone}) {
  useEffect(()=>{const t=setTimeout(onDone,2600);return()=>clearTimeout(t);},[]);
  return <div style={{position:"fixed",bottom:96,left:"50%",transform:"translateX(-50%)",background:P.green,color:"#fff",padding:"13px 28px",borderRadius:"100px",fontWeight:800,zIndex:9999,fontSize:"14px",boxShadow:"0 6px 24px rgba(46,125,82,0.4)",whiteSpace:"nowrap"}}>✓ {msg}</div>;
}

function Sheet({children,onClose}) {
  return (
    <div style={{position:"fixed",inset:0,background:"rgba(26,46,28,0.6)",zIndex:1000,display:"flex",alignItems:"flex-end",justifyContent:"center",backdropFilter:"blur(6px)"}}>
      <div style={{background:"#FAFCFA",borderRadius:"28px 28px 0 0",width:"100%",maxWidth:"660px",maxHeight:"93vh",overflowY:"auto",padding:"10px 22px 40px",boxShadow:"0 -8px 40px rgba(0,0,0,0.15)"}}>
        <div style={{width:"40px",height:"4px",background:P.border,borderRadius:"2px",margin:"14px auto 22px"}}/>
        {children}
      </div>
    </div>
  );
}

const Lbl = ({c,children}) => <div style={{fontSize:"11px",color:c||P.t3,fontWeight:800,letterSpacing:"1.5px",textTransform:"uppercase",marginBottom:"7px"}}>{children}</div>;

function Chip({color,children}) {
  return <span style={{background:color,color:"#fff",padding:"4px 11px",borderRadius:"100px",fontSize:"11px",fontWeight:800,whiteSpace:"nowrap",display:"inline-flex",alignItems:"center",gap:"4px",letterSpacing:"0.3px"}}>{children}</span>;
}

function Tog({label,active,color,onClick}) {
  return <button onClick={onClick} style={{flex:1,padding:"12px 8px",borderRadius:"12px",border:"1.5px solid "+(active?color:P.border),background:active?color+"18":P.card2,color:active?color:P.t3,fontWeight:700,fontSize:"13px",cursor:"pointer",transition:"all 0.2s"}}>{label}</button>;
}

function LRow({label,value,color}) {
  return <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",padding:"9px 0",borderBottom:"1px solid "+P.bg2}}><span style={{fontSize:"14px",color:P.t2}}>{label}</span><span style={{fontSize:"15px",color:color||P.t1,fontWeight:700}}>{value}</span></div>;
}

function FPill({label,active,onClick}) {
  return <button onClick={onClick} style={{padding:"8px 16px",borderRadius:"100px",border:"1.5px solid "+(active?P.green:P.border),background:active?P.green:"#fff",color:active?"#fff":P.t3,fontWeight:700,fontSize:"12px",whiteSpace:"nowrap",cursor:"pointer",transition:"all 0.2s",boxShadow:active?"0 2px 10px rgba(46,125,82,0.3)":"none"}}>{label}</button>;
}

function JobCard({job,onClick,onDelete}) {
  const st=STATUS[job.status],ft=FENCE_TYPES.find(f=>f.id===job.fenceType);
  const days=dUntil(job.installDate),urgent=job.status==="order_now"||job.status==="needs_costing";
  const ls=LEAD_SOURCES.find(l=>l.id===job.leadSource);
  const matList=(job.materials||[]).filter(m=>m.item&&m.qty);
  return (
    <div onClick={onClick} style={{background:P.card,border:"1.5px solid "+(urgent?P.red+"40":P.border),borderLeft:"5px solid "+st.bg,borderRadius:"18px",padding:"16px",marginBottom:"10px",cursor:"pointer",boxShadow:urgent?"0 4px 16px rgba(192,57,43,0.08)":"0 2px 8px rgba(45,90,50,0.06)"}}>

      {/* ROW 1: Status chips + price + delete */}
      <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",marginBottom:"8px"}}>
        <div style={{display:"flex",gap:"5px",flexWrap:"wrap"}}>
          <Chip color={st.bg}>{st.label}</Chip>
          {!job.leadSource&&<Chip color={P.amber}>⚠️ No Source</Chip>}
          {ls&&<Chip color={P.sage}>{ls.icon} {ls.label}</Chip>}
        </div>
        <div style={{display:"flex",gap:"8px",alignItems:"center",flexShrink:0}}>
          {parseFloat(job.contractAmount)>0&&<span style={{fontSize:"17px",fontWeight:900,color:P.green}}>{f$(parseFloat(job.contractAmount))}</span>}
          <button onClick={e=>{e.stopPropagation();onDelete&&onDelete();}} style={{background:P.bg2,border:"none",color:P.t3,cursor:"pointer",fontSize:"13px",padding:"6px 9px",borderRadius:"8px"}}>🗑</button>
        </div>
      </div>

      {/* ROW 2: Client name — big and bold */}
      <div style={{fontWeight:900,fontSize:"17px",color:P.t1,marginBottom:"5px",overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{job.name||job.client||"Unnamed Job"}</div>

      {/* ROW 3: ADDRESS — green, always visible */}
      {job.address
        ? <div style={{fontSize:"14px",color:P.green,fontWeight:700,marginBottom:"6px"}}>📍 {job.address}</div>
        : <div style={{fontSize:"13px",color:P.amber,fontWeight:600,marginBottom:"6px"}}>📍 No address entered</div>
      }

      {/* ROW 4: Fence type pill + install date */}
      <div style={{display:"flex",gap:"8px",alignItems:"center",marginBottom:"8px",flexWrap:"wrap"}}>
        <span style={{background:ft?.color||P.sage,color:"#fff",padding:"4px 12px",borderRadius:"100px",fontSize:"12px",fontWeight:800}}>{ft?.label||"No type"}</span>
        {job.installDate
          ? <span style={{fontSize:"13px",fontWeight:700,color:days!==null&&days<=7?P.amber:P.t2}}>
              📅 {fmtD(job.installDate)}
              {days!==null&&<span style={{marginLeft:"6px",opacity:0.85,fontWeight:600}}>({days<=0?"TODAY ⚡":days+"d away"})</span>}
            </span>
          : <span style={{fontSize:"13px",color:P.t3}}>📅 No date set</span>
        }
      </div>

      {/* ROW 5: Material list — visible without opening */}
      {matList.length>0&&(
        <div style={{background:P.bg2,borderRadius:"8px",padding:"7px 11px",fontSize:"12px",color:P.t2,fontWeight:600,lineHeight:1.5}}>
          📦 {matList.slice(0,3).map(m=>`${m.qty} ${m.unit} ${m.item}`).join("  ·  ")}
          {matList.length>3&&<span style={{color:P.t3}}> +{matList.length-3} more</span>}
        </div>
      )}

      {/* ROW 6: Attachments indicator */}
      {job.attachments&&job.attachments.length>0&&(
        <div style={{marginTop:"6px",fontSize:"12px",color:P.green,fontWeight:700}}>
          📎 {job.attachments.length} file{job.attachments.length>1?"s":""} attached (estimate/drawing)
        </div>
      )}
    </div>
  );
}

const BJ={id:"",name:"",client:"",phone:"",address:"",leadSource:"",fenceType:"white_pvc",installDate:"",leadTime:"standard",contractAmount:"",attachments:[],commissionRate:10,manualStatus:null,notes:"",materials:[{item:"",qty:"",unit:"panels"}],installComplete:false,costingDone:false,laborType:"crew",crewDays:"",crewAdjustment:"",crewAdjustmentNote:"",extraLaborCost:"",extraLaborNote:"",subAmount:"",actualMaterialCost:"",otherCosts:"",otherCostsNote:"",installNotes:""};

function JobModal({job,onSave,onClose}) {
  const [f,sf]=useState({...BJ,id:uid(),...(job||{})});
  const [tab,st]=useState("info");
  const s=(k,v)=>sf(p=>({...p,[k]:v}));
  const sM=(i,k,v)=>sf(p=>{const m=[...p.materials];m[i]={...m[i],[k]:v};return{...p,materials:m};});
  const {r,c,m,l,o,net}=calcP(f);
  const margin=r>0?((net/r)*100).toFixed(1):0;
  const crewBase=((parseFloat(f.crewDays)||0)*DAILY_CREW_RATE)+(parseFloat(f.crewAdjustment)||0);

  return (
    <Sheet onClose={onClose}>
      <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:"20px"}}>
        <div style={{fontSize:"22px",fontWeight:900,color:P.t1}}>{job?"Edit Job":"New Job"}</div>
        <button onClick={onClose} style={{background:P.bg2,border:"none",color:P.t3,width:"36px",height:"36px",borderRadius:"50%",cursor:"pointer",fontSize:"18px",display:"flex",alignItems:"center",justifyContent:"center",fontWeight:800}}>×</button>
      </div>
      <div style={{display:"flex",gap:"4px",background:P.bg2,borderRadius:"14px",padding:"4px",marginBottom:"22px"}}>
        {[["info","📋 Job Info"],["costing","💰 Labor Cost"]].map(([id,lbl])=>(
          <button key={id} onClick={()=>st(id)} style={{flex:1,padding:"11px",border:"none",cursor:"pointer",fontWeight:800,fontSize:"14px",borderRadius:"11px",background:tab===id?P.card:"transparent",color:tab===id?P.t1:P.t3,boxShadow:tab===id?"0 2px 8px rgba(45,90,50,0.1)":"none",transition:"all 0.2s"}}>{lbl}</button>
        ))}
      </div>

      {tab==="info"&&(
        <div style={{display:"flex",flexDirection:"column",gap:"16px"}}>

          {/* Lead Source — FIRST thing you see */}
          <div style={{background:!f.leadSource?P.amber+"15":P.green+"10",borderRadius:"14px",padding:"14px",border:"1.5px solid "+(f.leadSource?P.green+"40":P.amber+"50")}}>
            <Lbl c={f.leadSource?P.green:P.amber}>📍 LEAD SOURCE {!f.leadSource&&"— select one"}</Lbl>
            <div style={{display:"flex",gap:"6px",flexWrap:"wrap"}}>
              {LEAD_SOURCES.map(ls=>(
                <button key={ls.id} onClick={()=>s("leadSource",ls.id)} style={{padding:"8px 13px",borderRadius:"100px",border:"1.5px solid "+(f.leadSource===ls.id?P.green:P.border),background:f.leadSource===ls.id?P.green:P.card,color:f.leadSource===ls.id?"#fff":P.t2,fontWeight:700,fontSize:"12px",cursor:"pointer",transition:"all 0.2s"}}>
                  {ls.icon} {ls.label}
                </button>
              ))}
            </div>
          </div>

          {/* Basic info grid */}
          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"12px"}}>
            {[["JOB NAME","name","Smith Backyard","text"],["CLIENT","client","Client name","text"],["PHONE","phone","(305) 555-0000","tel"],["INSTALL DATE","installDate","","date"],["CONTRACT $","contractAmount","0.00","number"],["COMMISSION %","commissionRate","10","number"]].map(([lbl,k,ph,type])=>(
              <div key={k}><Lbl>{lbl}</Lbl><input style={inp()} type={type} value={f[k]} onChange={e=>s(k,e.target.value)} placeholder={ph} /></div>
            ))}
          </div>

          {/* Address */}
          <div><Lbl>ADDRESS</Lbl><input style={inp()} value={f.address} onChange={e=>s("address",e.target.value)} placeholder="123 Main St, Boca Raton" /></div>

          {/* Fence type */}
          <div>
            <Lbl>FENCE TYPE</Lbl>
            <div style={{display:"flex",gap:"7px",flexWrap:"wrap"}}>
              {FENCE_TYPES.map(ft=><button key={ft.id} onClick={()=>s("fenceType",ft.id)} style={{padding:"8px 14px",borderRadius:"100px",border:"2px solid "+(f.fenceType===ft.id?ft.color:P.border),background:f.fenceType===ft.id?ft.color:P.card2,color:f.fenceType===ft.id?"#fff":P.t2,fontWeight:700,fontSize:"12px",cursor:"pointer",transition:"all 0.2s"}}>{ft.label}</button>)}
            </div>
          </div>

          {/* Toggles */}
          <div style={{display:"flex",gap:"10px"}}>
            <Tog label={f.leadTime==="order_now"?"🚨 Order Now":"⏳ Standard"} active={f.leadTime==="order_now"} color={P.red} onClick={()=>s("leadTime",f.leadTime==="order_now"?"standard":"order_now")} />

          </div>

          {/* Material cost */}
          <div style={{background:"#F7FCF5",borderRadius:"16px",padding:"16px",border:"1.5px solid "+P.green+"40"}}>
            <Lbl c={P.green}>🪵 MATERIAL COST (enter anytime)</Lbl>
            <input style={{...inp({background:P.card,border:"1.5px solid "+P.green+"50"}),fontSize:"22px",fontWeight:900,color:P.green,textAlign:"center"}} type="number" value={f.actualMaterialCost} onChange={e=>s("actualMaterialCost",e.target.value)} placeholder="$0.00 — total spent on materials" />
          </div>

          {/* Materials list */}
          <div>
            <Lbl>MATERIALS NEEDED (for purchasing)</Lbl>
            {f.materials.map((m,i)=>(
              <div key={i} style={{display:"flex",gap:"7px",marginBottom:"8px",alignItems:"center"}}>
                <input style={{...inp(),flex:2,fontSize:"14px",padding:"10px 13px"}} value={m.item} onChange={e=>sM(i,"item",e.target.value)} placeholder="Item" />
                <input style={{...inp(),width:"65px",flex:"none",textAlign:"center",padding:"10px"}} type="number" value={m.qty} onChange={e=>sM(i,"qty",e.target.value)} placeholder="Qty" />
                <select style={{...inp(),flex:1,padding:"10px 12px",fontSize:"13px"}} value={m.unit} onChange={e=>sM(i,"unit",e.target.value)}>{MATERIAL_UNITS.map(u=><option key={u}>{u}</option>)}</select>
                <button onClick={()=>sf(p=>({...p,materials:p.materials.filter((_,x)=>x!==i)}))} style={{background:P.bg2,border:"none",color:P.red,cursor:"pointer",fontSize:"18px",padding:"8px 10px",borderRadius:"10px",lineHeight:1}}>×</button>
              </div>
            ))}
            <button onClick={()=>sf(p=>({...p,materials:[...p.materials,{item:"",qty:"",unit:"panels"}]}))} style={{width:"100%",padding:"11px",background:P.card2,border:"1.5px dashed "+P.border,borderRadius:"12px",color:P.t3,cursor:"pointer",fontWeight:700,fontSize:"13px"}}>+ Add Item</button>
          </div>

          {/* Status override */}
          <div>
            <Lbl>STATUS OVERRIDE</Lbl>
            <div style={{display:"flex",gap:"6px",flexWrap:"wrap"}}>
              <button onClick={()=>s("manualStatus",null)} style={{padding:"6px 13px",borderRadius:"100px",border:"1.5px solid "+(f.manualStatus==null?P.green:P.border),background:f.manualStatus==null?P.green+"18":P.card2,color:f.manualStatus==null?P.green:P.t3,fontWeight:700,fontSize:"12px",cursor:"pointer"}}>Auto</button>
              {Object.entries(STATUS).map(([k,v])=><button key={k} onClick={()=>s("manualStatus",k)} style={{padding:"6px 13px",borderRadius:"100px",border:"1.5px solid "+(f.manualStatus===k?v.bg:P.border),background:f.manualStatus===k?v.bg+"18":P.card2,color:f.manualStatus===k?v.bg:P.t3,fontWeight:700,fontSize:"11px",cursor:"pointer"}}>{v.label}</button>)}
            </div>
          </div>

          {/* ATTACHMENTS */}
          <div>
            <Lbl>ATTACHMENTS (Estimate & Drawing)</Lbl>
            <div style={{display:"flex",flexDirection:"column",gap:"8px"}}>
              {(f.attachments||[]).map((att,i)=>(
                <div key={i} style={{display:"flex",gap:"10px",alignItems:"center",background:P.bg2,borderRadius:"10px",padding:"10px 12px"}}>
                  <span style={{fontSize:"20px"}}>{att.type==="image"?"🖼️":"📄"}</span>
                  <div style={{flex:1,minWidth:0}}>
                    <div style={{fontSize:"13px",fontWeight:700,color:P.t1,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{att.name}</div>
                    <div style={{fontSize:"11px",color:P.t3}}>{att.type==="image"?"Drawing/Photo":"Document"}</div>
                  </div>
                  {att.type==="image"&&att.data&&(
                    <img src={att.data} alt={att.name} style={{width:"48px",height:"48px",objectFit:"cover",borderRadius:"6px",border:"1px solid "+P.border}} />
                  )}
                  <button onClick={()=>sf(p=>({...p,attachments:p.attachments.filter((_,x)=>x!==i)}))} style={{background:"none",border:"none",color:P.red,cursor:"pointer",fontSize:"18px",padding:"0 4px"}}>×</button>
                </div>
              ))}
              <label style={{display:"flex",alignItems:"center",gap:"10px",background:P.card2,border:"1.5px dashed "+P.border,borderRadius:"12px",padding:"12px 16px",cursor:"pointer"}}>
                <span style={{fontSize:"22px"}}>📎</span>
                <div>
                  <div style={{fontSize:"14px",fontWeight:700,color:P.t1}}>Attach Estimate or Drawing</div>
                  <div style={{fontSize:"12px",color:P.t3}}>PDF, JPG, PNG — tap to upload</div>
                </div>
                <input type="file" accept=".pdf,.jpg,.jpeg,.png" multiple style={{display:"none"}} onChange={e=>{
                  const files=Array.from(e.target.files);
                  files.forEach(file=>{
                    const reader=new FileReader();
                    reader.onload=ev=>{
                      const isImg=file.type.startsWith("image/");
                      sf(p=>({...p,attachments:[...(p.attachments||[]),{name:file.name,type:isImg?"image":"doc",data:ev.target.result}]}));
                    };
                    reader.readAsDataURL(file);
                  });
                  e.target.value="";
                }} />
              </label>
            </div>
          </div>

          <div><Lbl>NOTES</Lbl><textarea style={{...inp(),minHeight:"65px",resize:"vertical"}} value={f.notes} onChange={e=>s("notes",e.target.value)} placeholder="Supplier notes, access info, anything special..." /></div>
        </div>
      )}

      {tab==="costing"&&(
        <div style={{display:"flex",flexDirection:"column",gap:"16px"}}>
          <button onClick={()=>s("installComplete",!f.installComplete)} style={{width:"100%",padding:"16px",borderRadius:"16px",border:"none",cursor:"pointer",fontWeight:800,fontSize:"15px",background:f.installComplete?P.green:P.bg2,color:f.installComplete?"#fff":P.t3,boxShadow:f.installComplete?"0 4px 16px rgba(46,125,82,0.35)":"none",transition:"all 0.2s"}}>
            {f.installComplete?"✅  Install Complete — Enter Costs Below":"Tap to Mark Install Complete"}
          </button>

          {f.installComplete&&(<>
            <div style={{background:P.card2,borderRadius:"18px",padding:"18px",border:"1.5px solid "+P.border}}>
              <Lbl c={P.t2}>👷 LABOR</Lbl>
              <div style={{display:"flex",gap:"8px",marginBottom:"16px"}}>
                <Tog label="Our Crew" active={f.laborType==="crew"} color={P.green} onClick={()=>s("laborType","crew")} />
                <Tog label="Subcontractor" active={f.laborType==="sub"} color={P.green2} onClick={()=>s("laborType","sub")} />
              </div>
              {f.laborType==="crew"&&(
                <div style={{display:"flex",flexDirection:"column",gap:"12px"}}>
                  <div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:"10px",alignItems:"end"}}>
                    <div><Lbl>DAYS</Lbl><input style={{...inp(),textAlign:"center",fontSize:"26px",fontWeight:900,color:P.t1}} type="number" value={f.crewDays} onChange={e=>s("crewDays",e.target.value)} placeholder="0" step="0.5" min="0" /></div>
                    <div><Lbl>DAILY RATE</Lbl><div style={{...inp(),color:P.t3,textAlign:"center",cursor:"default"}}>${DAILY_CREW_RATE}/day</div></div>
                    <div><Lbl>CREW COST</Lbl><div style={{...inp({background:"#FFF8F7",border:"1.5px solid "+P.red+"40"}),color:P.red,fontWeight:800,textAlign:"center",cursor:"default"}}>{f$(crewBase)}</div></div>
                  </div>
                  <div style={{display:"grid",gridTemplateColumns:"130px 1fr",gap:"10px"}}>
                    <div><Lbl>ADJUSTMENT</Lbl><input style={inp()} type="number" value={f.crewAdjustment} onChange={e=>s("crewAdjustment",e.target.value)} placeholder="e.g. -144" /></div>
                    <div><Lbl>REASON</Lbl><input style={inp()} value={f.crewAdjustmentNote} onChange={e=>s("crewAdjustmentNote",e.target.value)} placeholder="Missing one guy..." /></div>
                  </div>
                </div>
              )}
              {f.laborType==="sub"&&<div><Lbl>AMOUNT PAID TO SUB</Lbl><input style={{...inp(),fontSize:"26px",fontWeight:900,color:P.green2,textAlign:"center"}} type="number" value={f.subAmount} onChange={e=>s("subAmount",e.target.value)} placeholder="$0.00" /></div>}
              <div style={{borderTop:"1px solid "+P.border,marginTop:"14px",paddingTop:"14px"}}>
                <Lbl>EXTRA LABOR (optional)</Lbl>
                <div style={{display:"grid",gridTemplateColumns:"120px 1fr",gap:"10px"}}>
                  <input style={inp()} type="number" value={f.extraLaborCost} onChange={e=>s("extraLaborCost",e.target.value)} placeholder="$0.00" />
                  <input style={inp()} value={f.extraLaborNote} onChange={e=>s("extraLaborNote",e.target.value)} placeholder="Paid someone to pick up gates..." />
                </div>
              </div>
              <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginTop:"14px",paddingTop:"12px",borderTop:"1px solid "+P.border}}>
                <span style={{color:P.t2,fontWeight:700}}>Total Labor</span>
                <span style={{color:P.red,fontWeight:900,fontSize:"24px"}}>{f$(labor(f))}</span>
              </div>
            </div>

            <div style={{background:"#F7FCF5",borderRadius:"18px",padding:"18px",border:"1.5px solid "+P.green+"40"}}>
              <Lbl c={P.green}>🪵 MATERIALS (already entered in Job Info tab)</Lbl>
              <div style={{...inp({background:P.card,border:"1.5px solid "+P.green+"30",cursor:"default"}),fontSize:"22px",fontWeight:900,color:P.green,textAlign:"center"}}>{f$(parseFloat(f.actualMaterialCost)||0)}</div>
              <div style={{fontSize:"12px",color:P.t3,marginTop:"6px",textAlign:"center"}}>To update, go back to Job Info tab</div>
            </div>

            <div style={{background:P.card2,borderRadius:"18px",padding:"18px",border:"1.5px solid "+P.border}}>
              <Lbl c={P.t2}>🏛️ OTHER COSTS</Lbl>
              <div style={{display:"grid",gridTemplateColumns:"130px 1fr",gap:"10px"}}>
                <div><Lbl>AMOUNT</Lbl><input style={inp()} type="number" value={f.otherCosts} onChange={e=>s("otherCosts",e.target.value)} placeholder="$0.00" /></div>
                <div><Lbl>WHAT FOR?</Lbl><input style={inp()} value={f.otherCostsNote} onChange={e=>s("otherCostsNote",e.target.value)} placeholder="Permits, dump fees..." /></div>
              </div>
            </div>

            <div style={{background:net>=0?"linear-gradient(135deg,#EEF8F2,#E0F4EA)":"linear-gradient(135deg,#FDF5F4,#FAE8E6)",border:"1.5px solid "+(net>=0?P.green+"40":P.red+"40"),borderRadius:"20px",padding:"22px"}}>
              <Lbl c={net>=0?P.green:P.red}>📊 JOB SUMMARY</Lbl>
              <LRow label="Revenue" value={"+"+f$(r)} color={P.green} />
              <LRow label={"Commission ("+f.commissionRate+"%)"} value={"-"+f$(c)} color={P.t2} />
              <LRow label="Labor" value={"-"+f$(labor(f))} color={P.red} />
              <LRow label="Materials" value={"-"+f$(m)} color={P.amber} />
              {o>0&&<LRow label="Other" value={"-"+f$(o)} color={P.t3} />}
              <div style={{display:"flex",justifyContent:"space-between",alignItems:"baseline",paddingTop:"16px",marginTop:"6px"}}>
                <span style={{fontWeight:900,fontSize:"17px",color:P.t1}}>NET PROFIT</span>
                <div style={{textAlign:"right"}}>
                  <div style={{color:net>=0?P.green:P.red,fontWeight:900,fontSize:"36px",letterSpacing:"-2px",lineHeight:1}}>{f$(net)}</div>
                  <div style={{color:net>=0?P.green:P.red,fontSize:"14px",fontWeight:700,marginTop:"2px"}}>{margin}% margin</div>
                </div>
              </div>
            </div>

            <div><Lbl>INSTALL NOTES</Lbl><textarea style={{...inp(),minHeight:"60px",resize:"vertical"}} value={f.installNotes} onChange={e=>s("installNotes",e.target.value)} placeholder="Issues, extras, leftover material..." /></div>

            <button onClick={()=>s("costingDone",!f.costingDone)} style={{width:"100%",padding:"16px",borderRadius:"16px",border:"2px solid "+P.green,background:f.costingDone?P.green:"transparent",color:f.costingDone?"#fff":P.green,fontWeight:900,fontSize:"15px",cursor:"pointer",boxShadow:f.costingDone?"0 4px 16px rgba(46,125,82,0.35)":"none",transition:"all 0.2s"}}>
              {f.costingDone?"✅  Locked":"Lock This Job Manually"}
            </button>
          </>)}
        </div>
      )}

      <div style={{display:"flex",gap:"10px",marginTop:"24px"}}>
        <button onClick={onClose} style={{flex:1,padding:"15px",borderRadius:"14px",border:"1.5px solid "+P.border,background:"transparent",color:P.t3,cursor:"pointer",fontWeight:700,fontSize:"15px"}}>Cancel</button>
        <button onClick={()=>onSave(f)} style={{flex:2,padding:"15px",borderRadius:"14px",border:"none",background:"linear-gradient(135deg,"+P.hero1+","+P.hero2+")",color:"#fff",cursor:"pointer",fontWeight:900,fontSize:"15px",boxShadow:"0 6px 20px rgba(46,125,82,0.4)"}}>Save Job</button>
      </div>
    </Sheet>
  );
}

function TxModal({tx,jobs,onSave,onClose}) {
  const b={id:uid(),date:today0(),description:"",amount:"",type:"out",category:"unknown",jobId:"",note:""};
  const [f,sf]=useState({...b,...(tx||{})});
  const s=(k,v)=>sf(p=>({...p,[k]:v}));
  return (
    <Sheet onClose={onClose}>
      <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:"20px"}}>
        <div style={{fontSize:"22px",fontWeight:900,color:P.t1}}>{tx?"Edit Transaction":"Add Transaction"}</div>
        <button onClick={onClose} style={{background:P.bg2,border:"none",color:P.t3,width:"36px",height:"36px",borderRadius:"50%",cursor:"pointer",fontSize:"18px",display:"flex",alignItems:"center",justifyContent:"center",fontWeight:800}}>×</button>
      </div>
      <div style={{display:"flex",flexDirection:"column",gap:"14px"}}>
        <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"12px"}}>
          <div><Lbl>DATE</Lbl><input style={inp()} type="date" value={f.date} onChange={e=>s("date",e.target.value)} /></div>
          <div><Lbl>AMOUNT ($)</Lbl><input style={{...inp(),fontSize:"20px",fontWeight:800}} type="number" value={f.amount} onChange={e=>s("amount",e.target.value)} placeholder="0.00" /></div>
        </div>
        <div><Lbl>DESCRIPTION</Lbl><input style={inp()} value={f.description} onChange={e=>s("description",e.target.value)} placeholder="What was this?" /></div>
        <div style={{display:"flex",gap:"10px"}}>
          <Tog label="💰 Money In" active={f.type==="in"} color={P.green} onClick={()=>s("type","in")} />
          <Tog label="💸 Money Out" active={f.type==="out"} color={P.red} onClick={()=>s("type","out")} />
        </div>
        <div>
          <Lbl>CATEGORY</Lbl>
          <div style={{display:"flex",gap:"6px",flexWrap:"wrap"}}>
            {TX_CATS.map(c=><button key={c.id} onClick={()=>s("category",c.id)} style={{padding:"7px 13px",borderRadius:"100px",border:"1.5px solid "+(f.category===c.id?c.color:P.border),background:f.category===c.id?c.color:P.card2,color:f.category===c.id?"#fff":P.t2,fontWeight:700,fontSize:"12px",cursor:"pointer",transition:"all 0.2s"}}>{c.icon} {c.label}</button>)}
          </div>
        </div>
        <div><Lbl>LINK TO JOB</Lbl><select style={inp()} value={f.jobId} onChange={e=>s("jobId",e.target.value)}><option value="">— Not linked —</option>{jobs.map(j=><option key={j.id} value={j.id}>{j.name||j.client}</option>)}</select></div>
        <div><Lbl>NOTE</Lbl><input style={inp()} value={f.note} onChange={e=>s("note",e.target.value)} placeholder="Any extra detail..." /></div>
      </div>
      <div style={{display:"flex",gap:"10px",marginTop:"22px"}}>
        <button onClick={onClose} style={{flex:1,padding:"15px",borderRadius:"14px",border:"1.5px solid "+P.border,background:"transparent",color:P.t3,cursor:"pointer",fontWeight:700}}>Cancel</button>
        <button onClick={()=>onSave(f)} style={{flex:2,padding:"15px",borderRadius:"14px",border:"none",background:"linear-gradient(135deg,"+P.hero1+","+P.hero2+")",color:"#fff",cursor:"pointer",fontWeight:900,boxShadow:"0 6px 20px rgba(46,125,82,0.4)"}}>Save</button>
      </div>
    </Sheet>
  );
}

function parseCSV(t){const l=t.trim().split("\n");if(l.length<2)return[];const h=l[0].split(",").map(x=>x.trim().toLowerCase().replace(/"/g,""));return l.slice(1).map(line=>{const v=line.match(/(".*?"|[^,]+)/g)||[];const o={};h.forEach((k,i)=>{o[k]=(v[i]||"").replace(/"/g,"").trim();});return o;}).filter(r=>Object.values(r).some(v=>v));}

function CSVImport({onImport,onClose}) {
  const [step,ss]=useState(1);const [raw,sr]=useState([]);const [hdrs,sh]=useState([]);const [map,sm]=useState({date:"",description:"",amount:"",type:""});const ref=useRef();
  const find=keys=>hdrs.find(h=>keys.some(k=>h.includes(k)))||"";
  const hFile=e=>{const file=e.target.files[0];if(!file)return;const rd=new FileReader();rd.onload=ev=>{const rows=parseCSV(ev.target.result);if(!rows.length)return;const h=Object.keys(rows[0]);sr(rows);sh(h);sm({date:find(["date","posted","trans"]),description:find(["desc","memo","payee","name","narrative"]),amount:find(["amount","debit","credit","transaction"]),type:find(["type","debit/credit","dr/cr"])});ss(2);};rd.readAsText(file);};
  const build=()=>raw.map(r=>({id:uid(),date:r[map.date]||"",description:r[map.description]||"",amount:Math.abs(parseFloat((r[map.amount]||"0").replace(/[$,]/g,""))||0),type:(r[map.type]||"").toLowerCase().includes("credit")||parseFloat((r[map.amount]||"0").replace(/[$,]/g,""))>0?"in":"out",category:"unknown",jobId:"",note:""})).filter(t=>t.amount>0);
  const Sb=({children,onClick,green=false})=><button onClick={onClick} style={{flex:2,padding:"14px",borderRadius:"14px",border:"none",background:green?"linear-gradient(135deg,"+P.hero1+","+P.hero2+")":"linear-gradient(135deg,"+P.hero1+","+P.hero2+")",color:"#fff",cursor:"pointer",fontWeight:900,boxShadow:"0 4px 16px rgba(46,125,82,0.4)"}}>{children}</button>;
  return (
    <Sheet onClose={onClose}>
      <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:"20px"}}>
        <div style={{fontSize:"22px",fontWeight:900,color:P.t1}}>📥 Import Bank CSV</div>
        <button onClick={onClose} style={{background:P.bg2,border:"none",color:P.t3,width:"36px",height:"36px",borderRadius:"50%",cursor:"pointer",fontSize:"18px",display:"flex",alignItems:"center",justifyContent:"center"}}>×</button>
      </div>
      {step===1&&<div style={{textAlign:"center",padding:"30px 0"}}><div style={{fontSize:"60px",marginBottom:"18px"}}>🏦</div><p style={{color:P.t2,lineHeight:1.7,fontSize:"15px",marginBottom:"28px"}}>Export transactions from your bank as CSV, then upload here every Friday or Sunday.</p><input ref={ref} type="file" accept=".csv" onChange={hFile} style={{display:"none"}} /><button onClick={()=>ref.current.click()} style={{background:"linear-gradient(135deg,"+P.hero1+","+P.hero2+")",border:"none",color:"#fff",padding:"16px 40px",borderRadius:"16px",fontWeight:900,cursor:"pointer",fontSize:"16px",boxShadow:"0 6px 20px rgba(46,125,82,0.4)"}}>Choose CSV File</button></div>}
      {step===2&&<div style={{display:"flex",flexDirection:"column",gap:"14px"}}><p style={{color:P.t2,lineHeight:1.6}}>Map your bank column names — auto-detected below.</p>{[["date","DATE"],["description","DESCRIPTION"],["amount","AMOUNT"],["type","TYPE (optional)"]].map(([k,lbl])=><div key={k}><Lbl>{lbl}</Lbl><select style={inp()} value={map[k]} onChange={e=>sm(p=>({...p,[k]:e.target.value}))}><option value="">— skip —</option>{hdrs.map(h=><option key={h} value={h}>{h}</option>)}</select></div>)}<div style={{display:"flex",gap:"10px",marginTop:"6px"}}><button onClick={()=>ss(1)} style={{flex:1,padding:"14px",borderRadius:"14px",border:"1.5px solid "+P.border,background:"transparent",color:P.t3,cursor:"pointer",fontWeight:700}}>Back</button><Sb onClick={()=>ss(3)}>Preview →</Sb></div></div>}
      {step===3&&(()=>{const prev=build().slice(0,5);return<div><p style={{color:P.t2,marginBottom:"14px"}}>First 5 rows — look right?</p>{prev.map((p,i)=><div key={i} style={{background:P.card2,borderRadius:"12px",padding:"12px 14px",marginBottom:"8px",display:"flex",justifyContent:"space-between",alignItems:"center",gap:"12px"}}><div style={{flex:1,minWidth:0}}><div style={{fontSize:"14px",fontWeight:700,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap",color:P.t1}}>{p.description||"—"}</div><div style={{fontSize:"12px",color:P.t3,marginTop:"2px"}}>{p.date}</div></div><span style={{color:p.type==="in"?P.green:P.red,fontWeight:900,fontSize:"16px",flexShrink:0}}>{p.type==="in"?"+":"-"}{f$(p.amount)}</span></div>)}<p style={{color:P.t3,fontSize:"13px",margin:"12px 0"}}>{raw.length} total rows · duplicates skipped automatically</p><div style={{display:"flex",gap:"10px"}}><button onClick={()=>ss(2)} style={{flex:1,padding:"14px",borderRadius:"14px",border:"1.5px solid "+P.border,background:"transparent",color:P.t3,cursor:"pointer",fontWeight:700}}>Back</button><Sb onClick={()=>onImport(build())}>Import {raw.length} Transactions ✓</Sb></div></div>;})()} 
    </Sheet>
  );
}

function BulkModal({jobs,onSave,onClose}) {
  const [tot,st]=useState("");const [sup,ss]=useState("");const [dt,sd]=useState(today0());const [nt,sn]=useState("");const [meth,sm]=useState("equal");const [sel,ssel]=useState([]);const [pcts,sp]=useState({});
  const aJ=jobs.filter(j=>!j.costingDone);
  const tog=id=>ssel(p=>p.includes(id)?p.filter(x=>x!==id):[...p,id]);
  const amt=parseFloat(tot)||0;const n=sel.length;
  const splits=useMemo(()=>{if(!n||!amt)return{};if(meth==="equal")return Object.fromEntries(sel.map(id=>[id,amt/n]));if(meth==="footage"){const fts=sel.map(id=>{const j=jobs.find(x=>x.id===id);const m=(j?.materials||[]).find(m=>m.unit==="linear ft"||m.unit==="panels");return{id,ft:parseFloat(m?.qty||0)};});const tot2=fts.reduce((s,f)=>s+f.ft,0);if(!tot2)return Object.fromEntries(sel.map(id=>[id,amt/n]));return Object.fromEntries(fts.map(({id,ft})=>[id,(ft/tot2)*amt]));}return Object.fromEntries(sel.map(id=>[id,amt*((parseFloat(pcts[id])||0)/100)]));},[sel,amt,meth,pcts]);
  const pctT=sel.reduce((s,id)=>s+(parseFloat(pcts[id])||0),0);
  return (
    <Sheet onClose={onClose}>
      <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:"20px"}}>
        <div><div style={{fontSize:"22px",fontWeight:900,color:P.t1}}>🛒 Split Bulk Order</div><div style={{fontSize:"13px",color:P.t3,marginTop:"3px"}}>One receipt — multiple jobs</div></div>
        <button onClick={onClose} style={{background:P.bg2,border:"none",color:P.t3,width:"36px",height:"36px",borderRadius:"50%",cursor:"pointer",fontSize:"18px",display:"flex",alignItems:"center",justifyContent:"center"}}>×</button>
      </div>
      <div style={{display:"flex",flexDirection:"column",gap:"14px"}}>
        <div><Lbl>TOTAL ORDER AMOUNT</Lbl><input style={{...inp({background:"#F7FCF5",border:"1.5px solid "+P.green+"50"}),fontSize:"28px",fontWeight:900,color:P.green,textAlign:"center"}} type="number" value={tot} onChange={e=>st(e.target.value)} placeholder="$0.00" /></div>
        <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"12px"}}>
          <div><Lbl>DATE</Lbl><input style={inp()} type="date" value={dt} onChange={e=>sd(e.target.value)} /></div>
          <div><Lbl>SUPPLIER</Lbl><input style={inp()} value={sup} onChange={e=>ss(e.target.value)} placeholder="Home Depot..." /></div>
        </div>
        <div><Lbl>NOTE</Lbl><input style={inp()} value={nt} onChange={e=>sn(e.target.value)} placeholder="What was purchased..." /></div>
        <div>
          <Lbl>SELECT JOBS</Lbl>
          {aJ.map(j=>{const ft=FENCE_TYPES.find(x=>x.id===j.fenceType);const s=sel.includes(j.id);return(
            <div key={j.id} onClick={()=>tog(j.id)} style={{display:"flex",gap:"12px",alignItems:"center",padding:"13px",background:s?P.green+"10":P.card2,borderRadius:"14px",border:"1.5px solid "+(s?P.green+"60":P.border),cursor:"pointer",marginBottom:"8px",transition:"all 0.2s"}}>
              <div style={{width:"24px",height:"24px",borderRadius:"8px",border:"2px solid "+(s?P.green:P.border2),background:s?P.green:"transparent",display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0,transition:"all 0.2s"}}>{s&&<span style={{color:"#fff",fontSize:"14px",fontWeight:900}}>✓</span>}</div>
              <div style={{flex:1}}><div style={{fontWeight:800,fontSize:"15px",color:P.t1}}>{j.name||j.client}</div><div style={{display:"flex",gap:"6px",marginTop:"4px"}}><Chip color={ft?.color||P.sage}>{ft?.label}</Chip>{j.installDate&&<span style={{fontSize:"11px",color:P.t3,alignSelf:"center"}}>📅 {fmtD(j.installDate)}</span>}</div></div>
              {s&&meth==="manual"&&<input style={{...inp({width:"75px",textAlign:"center",padding:"9px",fontSize:"16px",fontWeight:800}),flexShrink:0}} type="number" placeholder="%" value={pcts[j.id]||""} onClick={e=>e.stopPropagation()} onChange={e=>sp(p=>({...p,[j.id]:e.target.value}))} />}
            </div>
          );})}
        </div>
        {n>0&&<div><Lbl>HOW TO SPLIT</Lbl><div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:"8px"}}>{[["equal","⚖️ Equal"],["footage","📏 Footage"],["manual","✏️ Manual %"]].map(([v,l])=><Tog key={v} label={l} active={meth===v} color={P.green} onClick={()=>sm(v)} />)}</div>{meth==="manual"&&<div style={{fontSize:"12px",color:pctT===100?P.green:P.amber,textAlign:"right",marginTop:"8px",fontWeight:700}}>Total: {pctT}% {pctT!==100?"(must equal 100%)":"✓"}</div>}</div>}
        {n>0&&amt>0&&<div style={{background:P.card2,borderRadius:"16px",padding:"16px",border:"1px solid "+P.border}}><Lbl>SPLIT PREVIEW</Lbl>{sel.map(id=>{const j=jobs.find(x=>x.id===id);const a=splits[id]||0;return<div key={id} style={{display:"flex",justifyContent:"space-between",alignItems:"center",padding:"9px 0",borderBottom:"1px solid "+P.bg2}}><span style={{fontSize:"14px",color:P.t1,fontWeight:700}}>{j?.name||j?.client}</span><span style={{color:P.green,fontWeight:900,fontSize:"18px"}}>{f$(a)}</span></div>;})}</div>}
      </div>
      <div style={{display:"flex",gap:"10px",marginTop:"22px"}}>
        <button onClick={onClose} style={{flex:1,padding:"15px",borderRadius:"14px",border:"1.5px solid "+P.border,background:"transparent",color:P.t3,cursor:"pointer",fontWeight:700}}>Cancel</button>
        <button onClick={()=>onSave({id:uid(),date:dt,supplier:sup,note:nt,total:amt,method:meth,entries:sel.map(id=>({jobId:id,jobName:jobs.find(x=>x.id===id)?.name||"",amount:splits[id]||0}))})} disabled={!amt||!n||(meth==="manual"&&pctT!==100)} style={{flex:2,padding:"15px",borderRadius:"14px",border:"none",cursor:"pointer",fontWeight:900,fontSize:"15px",background:(!amt||!n)?P.bg2:"linear-gradient(135deg,"+P.hero1+","+P.hero2+")",color:(!amt||!n)?P.t3:"#fff",boxShadow:(!amt||!n)?"none":"0 6px 20px rgba(46,125,82,0.4)"}}>Apply to {n} Job{n!==1?"s":""}</button>
      </div>
    </Sheet>
  );
}

export default function App() {
  const [jobs,sJ]=useState([]);const [txs,sT]=useState([]);const [bal,sB]=useState("");
  const [expectedIn,sEI]=useState("");
  const [suppliersOwed,sSO]=useState("");
  const [expenses,sExp]=useState(DEFAULT_EXPENSES);
  const [showExpSettings,sES]=useState(false);
  const [tab,st]=useState("home");const [jm,sjm]=useState(null);const [tm,stm]=useState(null);
  const [csv,sc]=useState(false);const [bulk,sb]=useState(false);const [toast,sTo]=useState("");
  const [txF,stF]=useState("all");const [prF,spF]=useState("all");const [jF,sjF]=useState("all");

  useEffect(()=>{async function load(){try{const {data}=await supabase.from("app_data").select("*").eq("id","main").single();if(data?.payload){const p=data.payload;sJ(p.jobs||[]);sT(p.txs||[]);sB(p.bankBalance||"");sEI(p.expectedIn||"");sSO(p.suppliersOwed||"");if(p.expenses)sExp(p.expenses);}}catch(e){try{const d=localStorage.getItem("efg_v3");if(d){const p=JSON.parse(d);sJ(p.jobs||[]);sT(p.txs||[]);}}catch(e2){}}}load();},[]);
  useEffect(()=>{const t=setTimeout(async()=>{try{await supabase.from("app_data").upsert({id:"main",payload:{jobs,txs,bankBalance:bal,expectedIn,suppliersOwed,expenses},updated_at:new Date().toISOString()});}catch(e){}try{localStorage.setItem("efg_v3",JSON.stringify({jobs,txs,bankBalance:bal,expectedIn,suppliersOwed}));}catch(e){}},1500);return()=>clearTimeout(t);},[jobs,txs,bal,expectedIn,suppliersOwed]);

  const sJob=j=>{sJ(p=>{const e=p.find(x=>x.id===j.id);return e?p.map(x=>x.id===j.id?j:x):[...p,j];});sjm(null);sTo("Job saved");};
  const dJob=id=>{if(confirm("Delete this job?"))sJ(p=>p.filter(j=>j.id!==id));};
  const sTx=t=>{sT(p=>{const e=p.find(x=>x.id===t.id);return e?p.map(x=>x.id===t.id?t:x):[...p,t];});stm(null);sTo("Saved");};
  const dTx=id=>{if(confirm("Delete?"))sT(p=>p.filter(t=>t.id!==id));};
  const iCSV=n=>{sT(p=>{const e=new Set(p.map(t=>t.date+"|||"+t.description+"|||"+t.amount));const f=n.filter(t=>!e.has(t.date+"|||"+t.description+"|||"+t.amount));sTo("Imported "+f.length+" transactions");return[...p,...f];});sc(false);};
  const sBulk=o=>{sT(p=>[...p,{id:uid(),date:o.date,description:"Bulk Order — "+(o.supplier||"Supplier"),amount:o.total,type:"out",category:"materials",jobId:"",note:o.note}]);sJ(p=>p.map(j=>{const e=o.entries.find(x=>x.jobId===j.id);if(!e)return j;return{...j,actualMaterialCost:((parseFloat(j.actualMaterialCost)||0)+e.amount).toFixed(2)};}));sb(false);sTo("Split "+f$(o.total)+" across "+o.entries.length+" jobs");};

  const proc=useMemo(()=>jobs.map(j=>({...j,status:aStatus(j)})).sort((a,b)=>{const pa=STATUS[a.status]?.pri??99,pb=STATUS[b.status]?.pri??99;if(pa!==pb)return pa-pb;return(a.installDate||"9999").localeCompare(b.installDate||"9999");}),[jobs]);
  const urgent=useMemo(()=>proc.filter(j=>{
    if(j.status==="order_now") return true;
    // Fill labor only shows on dashboard if install date has already passed
    if(j.status==="fill_labor"||j.status==="needs_costing"){
      const d=dUntil(j.installDate);
      return d!==null && d<=0;
    }
    return false;
  }),[proc]);
  const active=useMemo(()=>proc.filter(j=>!j.costingDone),[proc]);
  const closed=useMemo(()=>proc.filter(j=>j.costingDone),[proc]);
  const balance=parseFloat(bal)||0;
  const commO=useMemo(()=>active.reduce((s,j)=>{const r=parseFloat(j.contractAmount)||0;return s+r*((parseFloat(j.commissionRate)||10)/100);},0),[active]);
  const expected=parseFloat(expectedIn)||0;
  const weeklyTotal=expenses.reduce((s,i)=>s+weeklyAmount(i),0);
  const safe=expected-weeklyTotal;
  const uncat=useMemo(()=>txs.filter(t=>t.category==="unknown").length,[txs]);
  const tIn=useMemo(()=>txs.filter(t=>t.type==="in").reduce((s,t)=>s+(parseFloat(t.amount)||0),0),[txs]);
  const tOut=useMemo(()=>txs.filter(t=>t.type==="out").reduce((s,t)=>s+(parseFloat(t.amount)||0),0),[txs]);
  const fJobs=useMemo(()=>{
    if(jF==="all") return proc.filter(j=>j.status==="order_now"||j.status==="upcoming"||j.status==="scheduled");
    if(jF==="fill_labor") return proc.filter(j=>j.status==="fill_labor"||j.status==="needs_costing");
    if(jF==="closed") return proc.filter(j=>j.status==="closed");
    if(jF==="no_source") return proc.filter(j=>!j.leadSource);
    return proc.filter(j=>j.status===jF);
  },[proc,jF]);
  const agg=useMemo(()=>aggMat(active),[active]);
  const pnl=useMemo(()=>{const now=new Date();const src=prF==="all"?closed:closed.filter(j=>{if(!j.installDate)return false;const mo=prF==="3m"?3:prF==="6m"?6:12;return(now-new Date(j.installDate+"T12:00:00"))/(1000*60*60*24*30)<=mo;});return src.reduce((acc,j)=>{const{r,c,m,l,o,net}=calcP(j);return{r:acc.r+r,c:acc.c+c,m:acc.m+m,l:acc.l+l,o:acc.o+o,net:acc.net+net,n:acc.n+1};},{r:0,c:0,m:0,l:0,o:0,net:0,n:0});},[closed,prF]);
  const txCat=useMemo(()=>{const m={};txs.filter(t=>t.type==="out").forEach(t=>{m[t.category]=(m[t.category]||0)+(parseFloat(t.amount)||0);});return m;},[txs]);
  const fTxs=useMemo(()=>[...txs].filter(t=>{if(txF==="uncategorized")return t.category==="unknown";if(txF==="in")return t.type==="in";if(txF==="out")return t.type==="out";return true;}).sort((a,b)=>(b.date||"").localeCompare(a.date||"")),[txs,txF]);

  return (
    <div style={{minHeight:"100vh",background:P.bg,color:P.t1,fontFamily:"'Inter',system-ui,sans-serif",paddingBottom:"90px"}}>

      {/* TOP BAR */}
      <div style={{background:P.card,borderBottom:"1px solid "+P.border,padding:"14px 18px",display:"flex",justifyContent:"space-between",alignItems:"center",position:"sticky",top:0,zIndex:50,boxShadow:"0 1px 8px rgba(45,90,50,0.08)"}}>
        <div>
          <div style={{fontSize:"10px",color:P.sage,fontWeight:900,letterSpacing:"2.5px",textTransform:"uppercase"}}>ELITE FENCE & GATE</div>
          <div style={{fontSize:"20px",fontWeight:900,color:P.t1,letterSpacing:"-0.5px"}}>{tab==="home"&&"Dashboard"}{tab==="jobs"&&"Jobs"}{tab==="buy"&&"What to Buy"}{tab==="money"&&"Money"}</div>
        </div>
        <div style={{display:"flex",gap:"8px"}}>
          {tab==="jobs"&&<><button onClick={()=>sb(true)} style={{background:P.card2,border:"1.5px solid "+P.border,color:P.t2,padding:"9px 14px",borderRadius:"12px",fontWeight:700,cursor:"pointer",fontSize:"13px"}}>🛒 Split</button><button onClick={()=>sjm("new")} style={{background:"linear-gradient(135deg,"+P.hero1+","+P.hero2+")",border:"none",color:"#fff",padding:"9px 18px",borderRadius:"12px",fontWeight:900,cursor:"pointer",fontSize:"14px",boxShadow:"0 4px 14px rgba(46,125,82,0.4)"}}>+ Job</button></>}

        </div>
      </div>

      <div style={{maxWidth:"720px",margin:"0 auto",padding:"20px 14px"}}>

        {/* HOME */}
        {tab==="home"&&(
          <div style={{display:"flex",flexDirection:"column",gap:"14px"}}>
            {urgent.length>0&&(
              <div>
                <div style={{display:"flex",alignItems:"center",gap:"8px",marginBottom:"12px"}}>
                  <div style={{width:"8px",height:"8px",borderRadius:"50%",background:P.red,boxShadow:"0 0 8px "+P.red}}/>
                  <span style={{fontSize:"12px",color:P.red,fontWeight:900,textTransform:"uppercase",letterSpacing:"1px"}}>Needs Attention — {urgent.length} job{urgent.length>1?"s":""}</span>
                </div>
                {urgent.map(j=><JobCard key={j.id} job={j} onClick={()=>sjm(j)} onDelete={()=>dJob(j.id)} />)}
              </div>
            )}
            {urgent.length===0&&(
              <div style={{background:"linear-gradient(135deg,"+P.hero1+","+P.hero2+")",borderRadius:"20px",padding:"22px",textAlign:"center"}}>
                <div style={{fontSize:"32px",marginBottom:"8px"}}>✅</div>
                <div style={{fontSize:"17px",fontWeight:800,color:"#fff"}}>All clear — nothing urgent</div>
                <div style={{fontSize:"13px",color:"rgba(255,255,255,0.6)",marginTop:"4px"}}>No jobs needing immediate attention</div>
              </div>
            )}
            <div style={{display:"grid",gridTemplateColumns:"repeat(3,1fr)",gap:"10px"}}>
              {[["Order Now",proc.filter(j=>j.status==="order_now").length,P.red],["Active",active.length,P.green],["Done",closed.length,P.t2]].map(([l,v,c])=>(
                <div key={l} onClick={()=>{st("jobs");sjF(l==="Order Now"?"order_now":l==="Active"?"all":"closed");}} style={{background:P.card,borderRadius:"18px",padding:"18px 12px",textAlign:"center",border:"1px solid "+P.border,cursor:"pointer"}}>
                  <div style={{fontSize:"34px",fontWeight:900,color:c,letterSpacing:"-1px"}}>{v}</div>
                  <div style={{fontSize:"11px",color:P.t3,marginTop:"4px",fontWeight:800,textTransform:"uppercase",letterSpacing:"0.5px"}}>{l}</div>
                </div>
              ))}
            </div>
            {proc.filter(j=>j.status==="fill_labor"||j.status==="needs_costing").length>0&&(
              <div onClick={()=>{st("jobs");sjF("fill_labor");}} style={{background:P.card,border:"1.5px solid "+P.amber+"50",borderRadius:"18px",padding:"16px",cursor:"pointer",display:"flex",justifyContent:"space-between",alignItems:"center"}}>
                <div>
                  <div style={{fontWeight:800,color:P.amber,fontSize:"15px"}}>✏️ {proc.filter(j=>j.status==="fill_labor"||j.status==="needs_costing").length} job{proc.filter(j=>j.status==="fill_labor"||j.status==="needs_costing").length>1?"s":""} missing labor cost</div>
                  <div style={{color:P.t3,fontSize:"13px",marginTop:"3px"}}>Tap to fill in → closes to profit</div>
                </div>
              </div>
            )}
          </div>
        )}
        {/* JOBS */}
        {tab==="jobs"&&(
          <div>
            <div style={{display:"flex",gap:"6px",overflowX:"auto",paddingBottom:"6px",marginBottom:"16px"}}>
              {[["all","All"],["order_now","🔴 Order Now"],["upcoming","🟡 Coming Up"],["scheduled","🟢 Scheduled"],["fill_labor","✏️ Fill Labor"],["closed","✅ Done"]].map(([v,l])=><FPill key={v} label={l} active={jF===v} onClick={()=>sjF(v)} />)}
            </div>
            {fJobs.length===0&&<div style={{textAlign:"center",padding:"60px 20px",color:P.t3}}><div style={{fontSize:"52px",marginBottom:"16px"}}>📋</div><div style={{fontSize:"16px",marginBottom:"20px"}}>No jobs here yet.</div><button onClick={()=>sjm("new")} style={{background:"linear-gradient(135deg,"+P.hero1+","+P.hero2+")",border:"none",color:"#fff",padding:"14px 30px",borderRadius:"14px",fontWeight:900,cursor:"pointer",fontSize:"15px",boxShadow:"0 6px 20px rgba(46,125,82,0.4)"}}>+ Add First Job</button></div>}
            {fJobs.map(j=><JobCard key={j.id} job={j} onClick={()=>sjm(j)} onDelete={()=>dJob(j.id)} />)}
          </div>
        )}

        {/* BUY */}
        {tab==="buy"&&(
          <div style={{display:"flex",flexDirection:"column",gap:"16px"}}>
            <div style={{background:P.card,borderRadius:"20px",padding:"22px",border:"1px solid "+P.border,boxShadow:"0 2px 8px rgba(45,90,50,0.06)"}}>
              <div style={{fontSize:"11px",color:P.sage,fontWeight:900,letterSpacing:"2px",textTransform:"uppercase",marginBottom:"6px"}}>ALL ACTIVE JOBS COMBINED</div>
              <div style={{fontSize:"22px",fontWeight:900,color:P.t1,marginBottom:"18px"}}>📦 Full Buy List</div>
              {agg.length===0?<div style={{textAlign:"center",padding:"30px",color:P.t3}}>No materials entered on active jobs yet.</div>:
                agg.map((m,i)=><div key={i} style={{display:"flex",justifyContent:"space-between",alignItems:"center",padding:"12px 14px",background:i%2===0?P.card2:P.card,borderRadius:"12px",marginBottom:"4px"}}><span style={{fontSize:"15px",fontWeight:700,color:P.t1}}>{m.item}</span><span style={{fontWeight:900,fontSize:"22px",color:P.green}}>{m.qty%1===0?m.qty:m.qty.toFixed(1)}<span style={{fontSize:"12px",color:P.t3,fontWeight:500,marginLeft:"5px"}}>{m.unit}</span></span></div>)
              }
            </div>
            {urgent.filter(j=>j.status==="order_now").length>0&&<div style={{background:"#FEF9F5",borderRadius:"20px",padding:"22px",border:"1.5px solid "+P.red+"30"}}>
              <div style={{fontSize:"12px",color:P.red,fontWeight:900,letterSpacing:"2px",textTransform:"uppercase",marginBottom:"14px"}}>🔴 ORDER THESE NOW</div>
              {urgent.filter(j=>j.status==="order_now").map(j=>{const ft=FENCE_TYPES.find(x=>x.id===j.fenceType);return(
                <div key={j.id} onClick={()=>sjm(j)} style={{display:"flex",gap:"10px",alignItems:"center",padding:"11px 0",borderBottom:"1px solid "+P.border,cursor:"pointer"}}>
                  <Chip color={ft?.color||P.sage}>{ft?.label}</Chip>
                  <span style={{flex:1,fontWeight:800,fontSize:"14px",color:P.t1}}>{j.name||j.client}</span>
                  <span style={{color:P.t3,fontSize:"12px",fontWeight:600}}>{fmtD(j.installDate)}</span>
                </div>
              );})}
            </div>}
          </div>
        )}

        {/* P&L */}
        {tab==="profit"&&(
          <div style={{display:"flex",flexDirection:"column",gap:"16px"}}>

            {/* Weekly fixed costs summary — editable */}
            <div style={{background:P.card,borderRadius:"20px",padding:"22px",border:"1px solid "+P.border,boxShadow:"0 2px 8px rgba(45,90,50,0.06)"}}>
              <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:"14px"}}>
                <div style={{fontSize:"11px",color:P.sage,fontWeight:900,letterSpacing:"2px",textTransform:"uppercase"}}>📋 FIXED EXPENSES</div>
                <button onClick={()=>sES(!showExpSettings)} style={{background:showExpSettings?P.green:P.bg2,border:"none",color:showExpSettings?"#fff":P.t2,padding:"6px 14px",borderRadius:"10px",cursor:"pointer",fontWeight:700,fontSize:"12px"}}>{showExpSettings?"Done":"Edit"}</button>
              </div>

              {expenses.map((exp,i)=>(
                <div key={exp.id} style={{display:"flex",alignItems:"center",gap:"8px",padding:"8px 0",borderBottom:"1px solid "+P.bg2}}>
                  {showExpSettings?(
                    <>
                      <input style={{...inp(),flex:2,fontSize:"13px",padding:"7px 10px"}} value={exp.label} onChange={e=>{const ex=[...expenses];ex[i]={...ex[i],label:e.target.value};sExp(ex);}} />
                      <input style={{...inp(),width:"90px",fontSize:"13px",padding:"7px 10px",textAlign:"right"}} type="number" value={exp.amount} onChange={e=>{const ex=[...expenses];ex[i]={...ex[i],amount:parseFloat(e.target.value)||0};sExp(ex);}} />
                      <select style={{...inp(),fontSize:"12px",padding:"7px 8px"}} value={exp.period} onChange={e=>{const ex=[...expenses];ex[i]={...ex[i],period:e.target.value};sExp(ex);}}>
                        <option value="weekly">weekly</option>
                        <option value="monthly">monthly</option>
                      </select>
                      <button onClick={()=>sExp(expenses.filter((_,x)=>x!==i))} style={{background:"none",border:"none",color:P.red,cursor:"pointer",fontSize:"18px",padding:"0 4px"}}>×</button>
                    </>
                  ):(
                    <>
                      <span style={{flex:1,fontSize:"14px",color:P.t1,fontWeight:600}}>{exp.label}</span>
                      <span style={{fontSize:"11px",color:P.t3,marginRight:"4px"}}>{exp.period==="monthly"?"monthly →":""}</span>
                      <span style={{color:P.red,fontWeight:800,fontSize:"14px"}}>{exp.period==="monthly"?f$(exp.amount)+"/mo":"-"+f$(weeklyAmount(exp))+"/wk"}</span>
                    </>
                  )}
                </div>
              ))}

              {showExpSettings&&(
                <button onClick={()=>sExp([...expenses,{id:Date.now().toString(),label:"New Expense",amount:0,period:"weekly"}])} style={{width:"100%",marginTop:"10px",padding:"10px",background:P.bg2,border:"1.5px dashed "+P.border,borderRadius:"10px",color:P.t3,cursor:"pointer",fontWeight:700,fontSize:"13px"}}>+ Add Expense</button>
              )}

              <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",paddingTop:"14px",marginTop:"6px",borderTop:"1px solid "+P.border}}>
                <span style={{fontWeight:900,fontSize:"15px",color:P.t1}}>Total Weekly</span>
                <span style={{color:P.red,fontWeight:900,fontSize:"20px"}}>{f$(weeklyTotal)}</span>
              </div>
            </div>

            {/* Job P&L */}
            <div style={{background:P.card,borderRadius:"20px",padding:"22px",border:"1px solid "+P.border,boxShadow:"0 2px 8px rgba(45,90,50,0.06)"}}>
              <div style={{fontSize:"11px",color:P.sage,fontWeight:900,letterSpacing:"2px",textTransform:"uppercase",marginBottom:"14px"}}>📊 JOB P&L — {pnl.n} CLOSED JOBS</div>
              <div style={{display:"flex",gap:"6px",marginBottom:"16px",flexWrap:"wrap"}}>
                {[["all","All Time"],["3m","3 Months"],["6m","6 Months"],["12m","12 Months"]].map(([v,l])=><FPill key={v} label={l} active={prF===v} onClick={()=>spF(v)} />)}
              </div>
              {pnl.n===0?<div style={{color:P.t3,textAlign:"center",padding:"20px",fontSize:"14px"}}>Jobs appear here once both material and labor are filled in.</div>:(
                <>
                  <LRow label="Total Revenue" value={"+"+f$(pnl.r)} color={P.green} />
                  <LRow label="Commission (10%)" value={"-"+f$(pnl.c)} color={P.t2} />
                  <LRow label="Labor" value={"-"+f$(pnl.l)} color={P.red} />
                  <LRow label="Materials" value={"-"+f$(pnl.m)} color={P.amber} />
                  {pnl.o>0&&<LRow label="Other" value={"-"+f$(pnl.o)} color={P.t3} />}
                  <div style={{display:"flex",justifyContent:"space-between",alignItems:"baseline",paddingTop:"16px",marginTop:"6px"}}>
                    <span style={{fontWeight:900,fontSize:"16px",color:P.t1}}>NET PROFIT</span>
                    <div style={{textAlign:"right"}}>
                      <div style={{color:pnl.net>=0?P.green:P.red,fontWeight:900,fontSize:"32px",letterSpacing:"-1.5px"}}>{f$(pnl.net)}</div>
                      {pnl.n>0&&<div style={{color:P.t3,fontSize:"12px",marginTop:"2px"}}>avg {f$(pnl.net/pnl.n)}/job</div>}
                    </div>
                  </div>
                </>
              )}
            </div>

            {/* Lead source breakdown */}
            {closed.length>0&&(()=>{
              const bySource={};
              closed.forEach(j=>{
                const src=j.leadSource||"unknown";
                if(!bySource[src]) bySource[src]={count:0,revenue:0,profit:0};
                const{r,net}=calcP(j);
                bySource[src].count++;
                bySource[src].revenue+=r;
                bySource[src].profit+=net;
              });
              return <div style={{background:P.card,borderRadius:"20px",padding:"22px",border:"1px solid "+P.border,boxShadow:"0 2px 8px rgba(45,90,50,0.06)"}}>
                <div style={{fontSize:"11px",color:P.sage,fontWeight:900,letterSpacing:"2px",textTransform:"uppercase",marginBottom:"14px"}}>📍 REVENUE BY LEAD SOURCE</div>
                {Object.entries(bySource).sort((a,b)=>b[1].revenue-a[1].revenue).map(([src,data])=>{
                  const ls=LEAD_SOURCES.find(l=>l.id===src);
                  return <div key={src} style={{display:"flex",justifyContent:"space-between",alignItems:"center",padding:"10px 0",borderBottom:"1px solid "+P.bg2}}>
                    <div>
                      <div style={{fontWeight:700,fontSize:"14px",color:P.t1}}>{ls?ls.icon+" "+ls.label:"❓ Unknown"}</div>
                      <div style={{fontSize:"12px",color:P.t3,marginTop:"2px"}}>{data.count} job{data.count>1?"s":""}</div>
                    </div>
                    <div style={{textAlign:"right"}}>
                      <div style={{fontWeight:800,fontSize:"15px",color:P.green}}>{f$(data.revenue)}</div>
                      <div style={{fontSize:"11px",color:data.profit>=0?P.green:P.red,marginTop:"1px"}}>profit {f$(data.profit)}</div>
                    </div>
                  </div>;
                })}
              </div>;
            })()}

            {/* Closed jobs list */}
            {closed.length>0&&<div style={{background:P.card,borderRadius:"20px",padding:"22px",border:"1px solid "+P.border,boxShadow:"0 2px 8px rgba(45,90,50,0.06)"}}>
              <div style={{fontSize:"11px",color:P.sage,fontWeight:900,letterSpacing:"2px",textTransform:"uppercase",marginBottom:"14px"}}>CLOSED JOBS DETAIL</div>
              {closed.map(j=>{const{r,c,m,l,o,net}=calcP(j);const ft=FENCE_TYPES.find(x=>x.id===j.fenceType);return(
                <div key={j.id} style={{padding:"12px 0",borderBottom:"1px solid "+P.bg2}}>
                  <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start"}}>
                    <div style={{flex:1}}>
                      <div style={{fontWeight:800,fontSize:"15px",color:P.t1}}>{j.name||j.client}</div>
                      {j.address&&<div style={{fontSize:"12px",color:P.green,marginTop:"2px"}}>📍 {j.address}</div>}
                      <div style={{display:"flex",gap:"6px",marginTop:"4px"}}><Chip color={ft?.color||P.sage}>{ft?.label}</Chip><span style={{fontSize:"12px",color:P.t3,alignSelf:"center"}}>{fmtD(j.installDate)}</span></div>
                    </div>
                    <div style={{textAlign:"right"}}>
                      <div style={{color:net>=0?P.green:P.red,fontWeight:900,fontSize:"18px"}}>{f$(net)}</div>
                      <div style={{color:P.t3,fontSize:"11px"}}>of {f$(r)}</div>
                    </div>
                  </div>
                </div>
              );})}
            </div>}
          </div>
        )}
      </div>

      {/* BOTTOM NAV */}
      <div style={{position:"fixed",bottom:0,left:0,right:0,background:P.card,borderTop:"1px solid "+P.border,display:"flex",zIndex:100,boxShadow:"0 -2px 16px rgba(45,90,50,0.08)"}}>
        {[{id:"home",icon:"🏠",label:"Home"},{id:"jobs",icon:"📋",label:"Jobs"},{id:"buy",icon:"📦",label:"Buy"},{id:"profit",icon:"📊",label:"P&L"}].map(n=>(
          <button key={n.id} onClick={()=>st(n.id)} style={{flex:1,padding:"10px 0 12px",border:"none",cursor:"pointer",background:"transparent",display:"flex",flexDirection:"column",alignItems:"center",gap:"3px"}}>
            <span style={{fontSize:"22px",lineHeight:1}}>{n.icon}</span>
            <span style={{fontSize:"10px",fontWeight:800,textTransform:"uppercase",letterSpacing:"0.5px",color:tab===n.id?P.green:P.t3,transition:"color 0.2s"}}>{n.label}</span>
            <div style={{width:tab===n.id?"22px":"0",height:"3px",background:"linear-gradient(90deg,"+P.green+","+P.mint+")",borderRadius:"2px",transition:"width 0.25s",marginTop:"2px"}}/>
          </button>
        ))}
      </div>

      {jm&&<JobModal job={jm==="new"?null:jm} onSave={sJob} onClose={()=>sjm(null)} />}
      {tm&&<TxModal tx={tm==="new"?null:tm} jobs={jobs} onSave={sTx} onClose={()=>stm(null)} />}
      {csv&&<CSVImport onImport={iCSV} onClose={()=>sc(false)} />}
      {bulk&&<BulkModal jobs={jobs} onSave={sBulk} onClose={()=>sb(false)} />}
      {toast&&<Toast msg={toast} onDone={()=>sTo("")} />}
    </div>
  );
}
