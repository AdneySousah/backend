const express = require('express');

// Importa os novos arquivos de rotas
const authRoutes = require('./routes/authRoutes');
const userRoutes = require('./routes/userRoutes');

const verifyToken = require('./Middleware/verifyToken');

const app = express();
const port = 3000;

// Middlewares
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// O Express usará os arquivos de rota importados
// Todas as rotas em authRoutes começarão com /api (ex: /api/login)
app.use('/api', authRoutes); 

// Todas as rotas em userRoutes começarão com /api (ex: /api/cadastro)
app.use('/api', userRoutes);

// Rota de exemplo protegida
app.get('/api/dashboard', verifyToken, (req, res) => {
  res.status(200).json({ 
    message: `Bem-vindo ao Dashboard! Seu ID de usuário é ${req.userId}.`
  });
});

// Rota raiz
app.get('/', (req, res) => {
  res.send('API de Autenticação está no ar!');
});

// Inicia o servidor
app.listen(port, () => {
  console.log(`Servidor rodando em http://localhost:${port}`);
});