import { Router } from "express";
import { pool } from "../db.js";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import crypto from "crypto";

const r = Router();

// Registro (CLIENT por padrão)
r.post("/register", async (req,res)=>{
  const {name,email,password,phone,birthdate,sex,role,crm} = req.body;
  if(!name || !email || !password) return res.status(400).json({error:"name,email,password required"});

  const [rows] = await pool.query("SELECT id FROM users WHERE email = :email",{email});
  if(rows.length) return res.status(409).json({error:"email already in use"});

  const password_hash = await bcrypt.hash(password,10);
  const matricula = Math.random().toString(36).slice(2,10).toUpperCase(); // gera a matrícula

  const [ins] = await pool.query(`
    INSERT INTO users(name,email,password_hash,phone,birthdate,sex,role,matricula,crm)
    VALUES(:name,:email,:password_hash,:phone,:birthdate,:sex,:role,:matricula, :crm)
  `,{
    name,
    email,
    password_hash,
    phone: phone ?? null,
    birthdate: birthdate ?? null,
    sex: sex ?? null,                // 'M' | 'F' | 'O' ou null
    role: role ?? "CLIENT",          // ou "ADMIN" se vier no body
    crm: crm,
    matricula                        // <-- AQUI ESTAVA FALTANDO
  });

  return res.json({id: ins.insertId, matricula});
});

// Login
r.post("/login", async (req,res)=>{
  const {email,password} = req.body;
  const [rows] = await pool.query("SELECT * FROM users WHERE email=:email AND is_active=1",{email});
  const u = rows[0];
  if(!u) return res.status(401).json({error:"invalid credentials"});
  const ok = await bcrypt.compare(password, u.password_hash);
  if(!ok) return res.status(401).json({error:"invalid credentials"});
  const token = jwt.sign({id:u.id, role:u.role, name:u.name}, process.env.JWT_SECRET, {expiresIn:"8h"});
  res.json({token, user:{id:u.id,name:u.name,role:u.role,matricula:u.matricula}});
});


//getCrm
r.get("/getCrm", async (req, res) => {
 
    try {

        const { name } = req.query;

        if (!name) {
            return res.status(400).json({ message: "O parâmetro 'name' é obrigatório." });
        }


        const [rows] = await pool.query("SELECT crm FROM users WHERE name = :name", { name });

        if (rows.length === 0) {
  
            return res.status(404).json({ message: "Usuário não encontrado." });
        }

        const user = rows[0];
        res.json({ crm: user.crm });

    } catch (error) {

        
        res.status(500).json({ message: "Erro interno no servidor." });
    }
});


// Forgot password: gera token
r.post("/forgot", async (req,res)=>{
  const {email} = req.body;
  const [rows] = await pool.query("SELECT id FROM users WHERE email=:email",{email});
  if(!rows.length) return res.json({ok:true}); // não revela
  const user_id = rows[0].id;
  const token = crypto.randomBytes(32).toString("hex");
  const expires_at = new Date(Date.now()+1000*60*15); // 15 min
  await pool.query(
    "INSERT INTO password_resets(user_id,token,expires_at) VALUES(:user_id,:token,:expires_at)",
    {user_id,token,expires_at}
  );
  // envie por email/whatsapp fora deste escopo
  res.json({ok:true, token_demo: token}); // remova em prod
});

// Reset
r.post("/reset", async (req,res)=>{
  const {token,new_password} = req.body;
  const [rows] = await pool.query(
    "SELECT * FROM password_resets WHERE token=:token AND used_at IS NULL AND expires_at>NOW()",
    {token}
  );
  const pr = rows[0];
  if(!pr) return res.status(400).json({error:"invalid/expired token"});
  const password_hash = await bcrypt.hash(new_password,10);
  await pool.query("UPDATE users SET password_hash=:password_hash WHERE id=:id",{password_hash,id:pr.user_id});
  await pool.query("UPDATE password_resets SET used_at=NOW() WHERE id=:id",{id:pr.id});
  res.json({ok:true});
});

export default r;
