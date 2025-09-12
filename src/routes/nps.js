import { Router } from "express";
import crypto from "crypto";
import { pool } from "../db.js";
import { requireAuth, requireRole } from "../middlewares/auth.js";

const r = Router();

function categorize(score){
  if(score >= 9) return "PROMOTER";
  if(score >= 7) return "NEUTRAL";
  return "DETRACTOR";
}

/**
 * POST /nps/send
 * Envia convite de NPS por WhatsApp a partir de um appointment_id.
 * - Requer ADMIN
 * - Cria (ou reaproveita) um registro pendente em nps_responses com token único
 * - Insere uma notificação em notifications (template: NPS_INVITE)
 * body: { appointment_id, landing_base_url? }
 *   landing_base_url (opcional) ex: "https://odontoclin.com/nps"
 *   o link final fica: {landing_base_url}?t={token}
 */
r.post("/send", requireAuth, requireRole("ADMIN"), async (req, res) => {
  const { appointment_id, landing_base_url = "https://example.com/nps" } = req.body;
  if(!appointment_id) return res.status(400).json({ error: "appointment_id required" });

  // pega dados do agendamento (paciente e admin)
  const [apRows] = await pool.query(`
    SELECT ap.id, ap.patient_id, ap.admin_id, u.name as patient_name, u.phone as patient_phone
    FROM appointments ap
    JOIN users u ON u.id = ap.patient_id
    WHERE ap.id = :appointment_id
  `, { appointment_id });

  const ap = apRows[0];
  if(!ap) return res.status(404).json({ error: "appointment not found" });

  // verifica se já existe NPS pendente para esse appointment
  const [npsRows] = await pool.query(`
    SELECT id, response_token, responded_at
    FROM nps_responses
    WHERE appointment_id = :appointment_id
    ORDER BY id DESC
    LIMIT 1
  `, { appointment_id });

  let token;
  if(npsRows.length && !npsRows[0].responded_at && npsRows[0].response_token){
    token = npsRows[0].response_token; // reaproveita token pendente
  } else {
    token = crypto.randomBytes(32).toString("hex"); // 64 chars
    await pool.query(`
      INSERT INTO nps_responses (user_id, appointment_id, score, category, comment, sent_at, channel, response_token)
      VALUES (:user_id, :appointment_id, NULL, 'NEUTRAL', NULL, NOW(), 'WHATSAPP', :token)
    `, { user_id: ap.patient_id, appointment_id, token });
  }

  // monta link para resposta
  const link = `${landing_base_url}?t=${token}`;

  // cria notificação na fila (payload como JSON string)
  const payload = JSON.stringify({
    patient_name: ap.patient_name,
    appointment_id,
    link
  });

  await pool.query(`
    INSERT INTO notifications (appointment_id, user_id, channel, template, payload_json, \`status\`)
    VALUES (:appointment_id, :user_id, 'WHATSAPP', 'NPS_INVITE', :payload, 'PENDING')
  `, { appointment_id, user_id: ap.patient_id, payload });

  // Retorna token e link (útil para testes); em prod você pode ocultar
  return res.json({ ok: true, token, link });
});


/**
 * POST /nps/respond
 * Registra a resposta do NPS a partir de um token (sem login).
 * body: { token, score, comment? }
 * score: 0..10
 */
r.post("/respond", async (req, res) => {
  const { token, score, comment } = req.body;
  if(!token || typeof score !== "number") {
    return res.status(400).json({ error: "token and numeric score required" });
  }
  if(score < 0 || score > 10) {
    return res.status(400).json({ error: "score must be between 0 and 10" });
  }

  const [rows] = await pool.query(`
    SELECT * FROM nps_responses
    WHERE response_token = :token
    LIMIT 1
  `, { token });

  const nps = rows[0];
  if(!nps) return res.status(404).json({ error: "invalid token" });
  if(nps.responded_at) return res.status(409).json({ error: "already answered" });

  const category = categorize(score);

  await pool.query(`
    UPDATE nps_responses
    SET score = :score,
        category = :category,
        comment = :comment,
        responded_at = NOW()
    WHERE id = :id
  `, { score, category, comment: comment ?? null, id: nps.id });

  return res.json({ ok: true, category });
});


/**
 * GET /nps/report
 * Relatório agregado de NPS (ADMIN). Aceita filtros opcionais por período.
 * query: ?from=YYYY-MM-DD&to=YYYY-MM-DD
 */
r.get("/report", requireAuth, requireRole("ADMIN"), async (req, res) => {
  const { from, to } = req.query;

  const where = [];
  const params = {};
  if(from){ where.push("responded_at >= :from"); params.from = `${from} 00:00:00`; }
  if(to){   where.push("responded_at <= :to");   params.to   = `${to} 23:59:59`; }

  const whereSql = where.length ? "WHERE responded_at IS NOT NULL AND " + where.join(" AND ")
                                : "WHERE responded_at IS NOT NULL";

  const [agg] = await pool.query(`
    SELECT
      COUNT(*)                                           AS total,
      SUM(CASE WHEN score BETWEEN 0 AND 6  THEN 1 ELSE 0 END) AS detractors,
      SUM(CASE WHEN score BETWEEN 7 AND 8  THEN 1 ELSE 0 END) AS neutrals,
      SUM(CASE WHEN score BETWEEN 9 AND 10 THEN 1 ELSE 0 END) AS promoters
    FROM nps_responses
    ${whereSql}
  `, params);

  const a = agg[0] || { total: 0, detractors: 0, neutrals: 0, promoters: 0 };
  const total = Number(a.total || 0);
  const promoters = Number(a.promoters || 0);
  const detractors = Number(a.detractors || 0);
  const nps = total > 0 ? Math.round(((promoters - detractors) / total) * 1000) / 10 : 0;

  res.json({
    total,
    detractors: Number(a.detractors || 0),
    neutrals: Number(a.neutrals || 0),
    promoters,
    nps // escala -100..+100 (ex.: 62.5)
  });
});

export default r;
