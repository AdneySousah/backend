const mysql = require('mysql2/promise');


// Cria uma pool de conexões com o banco de dados
const pool = mysql.createPool({
  host: 'odontoclin.mysql.uhserver.com',
  user: 'adney2240', // Geralmente 'root' para ambiente local
  password: 'Sousa36732751@',
  database: 'odontoclin',
  port:'3306',
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0
});

// Testa a conexão
async function testConnection() {
  try {
    const connection = await pool.getConnection();
    console.log('Conexão com o banco de dados bem-sucedida!');
    connection.release(); // Libera a conexão de volta para a pool
  } catch (error) {
    console.error('Erro ao conectar com o banco de dados:', error);
  }
}

testConnection();

module.exports = pool;