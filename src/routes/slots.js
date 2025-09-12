import { Router } from "express";
import { pool } from "../db.js";
import { requireAuth, requireRole } from "../middlewares/auth.js";

const r = Router();

// Cliente vê slots disponíveis
r.get("/available", async (req,res)=>{
  const {date, admin_id} = req.query;
  const [rows] = await pool.query(`
    SELECT id, slot_date, start_time, end_time
    FROM schedule_slots
    WHERE status='AVAILABLE' AND deleted_at IS NULL
      AND (:date IS NULL OR slot_date=:date)
      AND (:admin_id IS NULL OR admin_id=:admin_id)
    ORDER BY slot_date, start_time
  `,{date:date??null, admin_id:admin_id??null});
  res.json(rows);
});

// Admin edita/bloqueia slot
r.patch("/:id", requireAuth, requireRole("ADMIN"), async (req,res)=>{
  const admin_id = req.user.id;
  const {id} = req.params;
  const {end_time, override_duration_min, status, notes} = req.body;

  const [own] = await pool.query("SELECT * FROM schedule_slots WHERE id=:id AND admin_id=:admin_id",{id,admin_id});
  if(!own.length) return res.status(404).json({error:"slot not found"});
  await pool.query(`
    UPDATE schedule_slots
      SET end_time = COALESCE(:end_time,end_time),
          override_duration_min = :override_duration_min,
          status = COALESCE(:status,status),
          notes = COALESCE(:notes,notes),
          updated_at = NOW()
    WHERE id=:id
  `,{id,end_time:end_time??null, override_duration_min:override_duration_min??null, status:status??null, notes:notes??null});
  res.json({ok:true});
});

// Apagar em massa por dia (soft delete)
r.delete("/by-day", requireAuth, requireRole("ADMIN"), async (req,res)=>{
  const admin_id = req.user.id;
  const {slot_date} = req.body;
  await pool.query(`UPDATE schedule_slots SET deleted_at=NOW() WHERE admin_id=:admin_id AND slot_date=:slot_date`,{admin_id,slot_date});
  res.json({ok:true});
});

export default r;
