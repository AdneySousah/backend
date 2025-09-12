import { Router } from "express";
import { pool } from "../db.js";
import { requireAuth, requireRole } from "../middlewares/auth.js";

const r = Router();

// Criar agendamento (CLIENT)
r.post("/", requireAuth, requireRole("CLIENT"), async (req,res)=>{
  const conn = await pool.getConnection();
  try{
    const patient_id = req.user.id;
    const {slot_id, service_id} = req.body;

    await conn.beginTransaction();

    // lock do slot
    const [slotRows] = await conn.query("SELECT * FROM schedule_slots WHERE id=:slot_id FOR UPDATE",{slot_id});
    const slot = slotRows[0];
    if(!slot || slot.status!=="AVAILABLE" || slot.deleted_at) {
      await conn.rollback(); return res.status(409).json({error:"slot not available"});
    }

    // preço do serviço
    const [svcRows] = await conn.query("SELECT price_cents FROM services WHERE id=:service_id AND is_active=1",{service_id});
    const svc = svcRows[0];
    if(!svc){ await conn.rollback(); return res.status(400).json({error:"invalid service"}); }

    // cria appointment (1:1 com slot)
    const [apIns] = await conn.query(`
      INSERT INTO appointments(slot_id,admin_id,patient_id,service_id,price_cents,status)
      VALUES(:slot_id,:admin_id,:patient_id,:service_id,:price_cents,'SCHEDULED')
    `,{slot_id,admin_id:slot.admin_id,patient_id,service_id,price_cents:svc.price_cents});

    await conn.query("UPDATE schedule_slots SET status='BOOKED' WHERE id=:slot_id",{slot_id});
    await conn.query(`
      INSERT INTO appointment_status_history(appointment_id,from_status,to_status,by_user_id,channel)
      VALUES(:appointment_id,NULL,'SCHEDULED',:by_user_id,'WEB')`,
      {appointment_id: apIns.insertId, by_user_id: patient_id });

    await conn.commit();
    res.json({id: apIns.insertId});
  }catch(e){
    try{ await pool.query("DO 1"); }catch{}
    try{ await (await pool.getConnection()).rollback(); }catch{}
    res.status(500).json({error:"failed to create appointment"});
  }finally{
    conn.release();
  }
});

// Mudança de status (ADMIN)
async function setStatus(req,res,to,stampField){
  const admin_id = req.user.id;
  const {id} = req.params;

  const [rows] = await pool.query("SELECT * FROM appointments WHERE id=:id AND admin_id=:admin_id",{id,admin_id});
  const ap = rows[0]; if(!ap) return res.status(404).json({error:"appointment not found"});

  await pool.query(
    `UPDATE appointments SET status=:to, ${stampField}=NOW() WHERE id=:id`,
    {to,id}
  );
  await pool.query(
    `INSERT INTO appointment_status_history(appointment_id,from_status,to_status,by_user_id,channel)
     VALUES(:id,:from_status,:to_status,:by_user_id,'WEB')`,
    {id,from_status:ap.status,to_status:to,by_user_id:admin_id}
  );

  if(to==="CANCELLED"){
    await pool.query(`UPDATE schedule_slots SET status='AVAILABLE' WHERE id=:slot_id`,{slot_id:ap.slot_id});
  }
  res.json({ok:true});
}

import { requireAuth as A, requireRole as R } from "../middlewares/auth.js";
r.post("/:id/confirm", A, R("ADMIN"), (req,res)=>setStatus(req,res,"CONFIRMED","confirmed_at"));
r.post("/:id/present", A, R("ADMIN"), (req,res)=>setStatus(req,res,"PRESENT","checkin_at"));
r.post("/:id/absent",  A, R("ADMIN"), (req,res)=>setStatus(req,res,"ABSENT","no_show_at"));
r.post("/:id/cancel",  A, R("ADMIN","CLIENT"), async (req,res)=>{
  // admin pode sempre; cliente só se ainda SCHEDULED/CONFIRMED e em horário permitido (regra a seu critério)
  return setStatus(req,res,"CANCELLED","cancelled_at");
});

// Listagens
r.get("/", requireAuth, async (req,res)=>{
  const {role,id} = req.user;
  let q = `
    SELECT ap.*, s.slot_date, s.start_time, s.end_time, sv.description as service_desc
    FROM appointments ap
    JOIN schedule_slots s ON s.id=ap.slot_id
    JOIN services sv ON sv.id=ap.service_id
  `;
  const where = role==="ADMIN" ? "WHERE ap.admin_id=:id" : "WHERE ap.patient_id=:id";
  const [rows] = await pool.query(q+where+" ORDER BY s.slot_date,s.start_time",{id});
  res.json(rows);
});

export default r;
