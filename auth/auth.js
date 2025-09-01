
import express from 'express'
import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import db from '../db/db'


const router = express.Router();

// Rota de Login
router.post('/login', async (req, res) => {
  const { email, senha } = req.body;

  // Validação simples dos dados de entrada
  if (!email || !senha) {
    return res.status(400).json({ message: 'Email e senha são obrigatórios.' });
  }

  try {
    // Busca o usuário na tabela 'users' pelo email
    const [rows] = await db.execute('SELECT * FROM users WHERE email = ?', [email]);

    if (rows.length === 0) {
      return res.status(401).json({ message: 'Credenciais inválidas.' });
    }

    const user = rows[0];

    // Compara a senha enviada com a senha hash armazenada no banco
    // Assumindo que a senha no banco está hasheada com bcrypt
    const isPasswordValid = await bcrypt.compare(senha, user.senha); // 'user.senha' deve ser o nome da sua coluna de senha

    if (!isPasswordValid) {
      return res.status(401).json({ message: 'Credenciais inválidas.' });
    }

    // Se a senha for válida, gera o token JWT
    const token = jwt.sign(
      { 
        id: user.id, // Supondo que sua tabela tenha uma coluna 'id'
        email: user.email,
        telefone: user.telefone // Supondo que sua tabela tenha uma coluna 'telefone'
      },
      'a82jsd-!@#kL90qpw_jaksdHA@&*(2sjdhaASd', // Troque por uma chave segura, idealmente em variáveis de ambiente
      {
        expiresIn: '1h' // O token expira em 1 hora
      }
    );

    // Retorna o token para o cliente
    res.status(200).json({
      auth: true,
      token: token,
      user: {
        id: user.id,
        email: user.email,
        nome: user.nome, // Exemplo de outro dado que pode ser retornado
        telefone: user.telefone
      }
    });

  } catch (error) {
    console.error('Erro no servidor durante o login:', error);
    res.status(500).json({ message: 'Erro interno no servidor.' });
  }
});

module.exports = router;