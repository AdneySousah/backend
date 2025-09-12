import { Router } from "express";
import { pool } from "../db.js";
import { requireAuth, requireRole } from "../middlewares/auth.js";

const r = Router();

r.post("/", requireAuth, requireRole("ADMIN"), async (req,res)=>{
  const {appointment_id, amount_cents, method} = req.body;
  await pool.query(
    `INSERT INTO payments(appointment_id,amount_cents,method) VALUES(:appointment_id,:amount_cents,:method)`,
    {appointment_id,amount_cents,method}
  );
  res.json({ok:true});
});

r.get("/daily", requireAuth, requireRole("ADMIN"), async (req,res)=>{
  const admin_id = req.user.id;
  const [rows] = await pool.query(`
    SELECT DATE(p.paid_at) as day, SUM(p.amount_cents) as total_cents
    FROM payments p
    JOIN appointments ap ON ap.id = p.appointment_id
    WHERE ap.admin_id = :admin_id
    GROUP BY day
    ORDER BY day DESC
  `,{admin_id});
  res.json(rows);
});

export default r;
