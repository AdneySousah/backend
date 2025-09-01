const jwt = require('jsonwebtoken');

function verifyToken(req, res, next) {
  const token = req.headers['x-access-token'];

  if (!token) {
    return res.status(403).json({ auth: false, message: 'Nenhum token fornecido.' });
  }

  jwt.verify(token, 'a82jsd-!@#kL90qpw_jaksdHA@&*(2sjdhaASd', (err, decoded) => {
    if (err) {
      return res.status(500).json({ auth: false, message: 'Falha ao autenticar o token.' });
    }

    // Se tudo estiver ok, salva o id do usuário decodificado na requisição para uso posterior
    req.userId = decoded.id;
    next();
  });
}

module.exports = verifyToken;