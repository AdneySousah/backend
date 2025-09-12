import { Router } from "express";
import { pool } from "../db.js";
import { requireAuth, requireRole } from "../middlewares/auth.js";

const r = Router();

r.get("/", async (_req,res)=>{
  const [rows] = await pool.query("SELECT id,description,price_cents,default_duration_min,is_active FROM services WHERE is_active=1");
  res.json(rows);
});

r.post("/", requireAuth, requireRole("ADMIN"), async (req,res)=>{
  const {description,price_cents,default_duration_min,is_active=1} = req.body;
  const [ins] = await pool.query(
    `INSERT INTO services(description,price_cents,default_duration_min,is_active)
     VALUES(:description,:price_cents,:default_duration_min,:is_active)`,
    {description,price_cents,default_duration_min,is_active}
  );
  res.json({id:ins.insertId});
});

r.put("/:id", requireAuth, requireRole("ADMIN"), async (req,res)=>{
  const {id} = req.params;
  const {description,price_cents,default_duration_min,is_active} = req.body;
  await pool.query(
    `UPDATE services SET description=:description, price_cents=:price_cents,
     default_duration_min=:default_duration_min, is_active=:is_active, updated_at=NOW()
     WHERE id=:id`,
    {description,price_cents,default_duration_min,is_active,id}
  );
  res.json({ok:true});
});

export default r;
