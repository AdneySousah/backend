const express = require('express');
const bcrypt = require('bcryptjs');
const db = require('../db/db'); // O caminho também é '../db.js'

const router = express.Router();

// Rota de Cadastro de Usuário
router.post('/cadastro', async (req, res) => {
  const { user, email, senha, telefone } = req.body;

  if (!user || !email || !senha || !telefone) {
    return res.status(400).json({ message: 'Todos os campos são obrigatórios.' });
  }

  try {
    const [existingUser] = await db.execute('SELECT email FROM users WHERE email = ?', [email]);

    if (existingUser.length > 0) {
      return res.status(409).json({ message: 'Este email já está cadastrado.' });
    }

    const saltRounds = 10;
    const senhaHash = await bcrypt.hash(senha, saltRounds);

    const sql = 'INSERT INTO users (user, email, senha, telefone) VALUES (?, ?, ?, ?)';
    await db.execute(sql, [user, email, senhaHash, telefone]);

    res.status(201).json({ message: 'Usuário cadastrado com sucesso!' });

  } catch (error) {
    console.error('Erro no servidor durante o cadastro:', error);
    res.status(500).json({ message: 'Erro interno no servidor.' });
  }
});

module.exports = router;