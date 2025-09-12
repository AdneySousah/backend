import { Router } from "express";
import { pool } from "../db.js";
import { requireAuth, requireRole } from "../middlewares/auth.js";

const r = Router();

// CRUD de regras
r.get("/", requireAuth, requireRole("ADMIN"), async (req,res)=>{
  const admin_id = req.user.id;
  const [rows] = await pool.query("SELECT * FROM availability_rules WHERE admin_id=:admin_id AND is_active=1",{admin_id});
  res.json(rows);
});

r.post("/", requireAuth, requireRole("ADMIN"), async (req,res)=>{
  const admin_id = req.user.id;
  const {
    start_date, end_date, days_of_week, start_time, end_time,
    slot_duration_min, gap_min, has_lunch_break=0, lunch_start_time=null, lunch_end_time=null
  } = req.body;

  const [ins] = await pool.query(`
    INSERT INTO availability_rules
    (admin_id,start_date,end_date,days_of_week,start_time,end_time,slot_duration_min,gap_min,has_lunch_break,lunch_start_time,lunch_end_time)
    VALUES(:admin_id,:start_date,:end_date,:days_of_week,:start_time,:end_time,:slot_duration_min,:gap_min,:has_lunch_break,:lunch_start_time,:lunch_end_time)
  `,{admin_id,start_date,end_date,days_of_week,start_time,end_time,slot_duration_min,gap_min,has_lunch_break,lunch_start_time,lunch_end_time});
  res.json({id:ins.insertId});
});

// Geração de slots a partir da regra, para um range
r.post("/:id/generate-slots", requireAuth, requireRole("ADMIN"), async (req,res)=>{
  const admin_id = req.user.id;
  const rule_id = Number(req.params.id);
  const { date_from, date_to } = req.body;

  const [rulesRows] = await pool.query(
    "SELECT * FROM availability_rules WHERE id=:rule_id AND admin_id=:admin_id AND is_active=1",
    {rule_id,admin_id}
  );
  const rule = rulesRows[0];
  if(!rule) return res.status(404).json({error:"rule not found"});

  // util local: transformar SET em array
  const days = String(rule.days_of_week).split(","); // ["MON","TUE",...]

  // gerar dias entre date_from e date_to
  const start = new Date(date_from);
  const end = new Date(date_to);
  const tasks = [];
  for(let d=new Date(start); d<=end; d.setDate(d.getDate()+1)){
    const dow = ["SUN","MON","TUE","WED","THU","FRI","SAT"][d.getDay()];
    if(!days.includes(dow)) continue;

    // constrói janelas no dia
    const toTime = (t)=>{ const [H,M,S="00"]=t.split(":"); return Number(H)*60+Number(M); };
    const fromMin = toTime(rule.start_time), toMin = toTime(rule.end_time);
    const lunchStart = rule.has_lunch_break ? toTime(rule.lunch_start_time) : null;
    const lunchEnd   = rule.has_lunch_break ? toTime(rule.lunch_end_time)   : null;

    for(let cursor=fromMin; cursor+rule.slot_duration_min<=toMin; cursor += rule.slot_duration_min + rule.gap_min){
      const inLunch = rule.has_lunch_break && !(cursor+rule.slot_duration_min<=lunchStart || cursor>=lunchEnd);
      if(inLunch) continue;

      const dayStr = d.toISOString().slice(0,10);
      const stH = String(Math.floor(cursor/60)).padStart(2,"0");
      const stM = String(cursor%60).padStart(2,"0");
      const et   = cursor + rule.slot_duration_min;
      const enH = String(Math.floor(et/60)).padStart(2,"0");
      const enM = String(et%60).padStart(2,"0");

      tasks.push(pool.query(`
        INSERT IGNORE INTO schedule_slots
        (admin_id, rule_id, slot_date, start_time, end_time, status)
        VALUES(:admin_id,:rule_id,:slot_date,:start_time,:end_time,'AVAILABLE')
      `,{admin_id,rule_id,slot_date:dayStr,start_time:`${stH}:${stM}:00`,end_time:`${enH}:${enM}:00`}));
    }
  }

  await Promise.all(tasks);
  res.json({ok:true, created: tasks.length});
});

export default r;
