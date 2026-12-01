
const express = require('express');
const mysql = require('mysql2');
const cors = require('cors');
const path = require('path');
const crypto = require('crypto');

const app = express();
const port = 3000;

app.use(cors());
app.use(express.json());

const connection = mysql.createConnection({
    host: 'localhost',
    user: 'root',
    password: '',
    database: 'Marcel'
});

const pastaFront = path.join(__dirname, '..', 'vintage_front-NOVO');
const tokens = new Map();

app.use(express.static(pastaFront));

function executar(sql, valores = []) {
    return new Promise((resolve, reject) => {
        connection.query(sql, valores, (erro, resultado) => {
            if (erro) reject(erro);
            else resolve(resultado);
        });
    });
}

function protegerSenha(senha) {
    const salt = crypto.randomBytes(16).toString('hex');
    const hash = crypto.scryptSync(senha, salt, 64).toString('hex');
    return salt + ':' + hash;
}

function verificarSenha(senha, senhaSalva) {
    if (!senhaSalva || !senhaSalva.includes(':')) return false;

    const [salt, hash] = senhaSalva.split(':');
    const hashAtual = crypto.scryptSync(senha, salt, 64);
    const hashSalvo = Buffer.from(hash, 'hex');

    return hashAtual.length === hashSalvo.length &&
        crypto.timingSafeEqual(hashAtual, hashSalvo);
}

app.post('/api/cadastro', async (req, res) => {
    try {
        const { nome, email, senha } = req.body;

        if (!nome || !email || !senha) {
            return res.status(400).json({
                erro: 'Preencha todos os campos.'
            });
        }

        if (senha.length < 6) {
            return res.status(400).json({
                erro: 'A senha deve ter pelo menos 6 caracteres.'
            });
        }

        const emailFormatado = email.trim().toLowerCase();

        const existente = await executar(
            'SELECT id FROM clientes WHERE email = ?',
            [emailFormatado]
        );

        if (existente.length > 0) {
            return res.status(409).json({
                erro: 'Este e-mail já está cadastrado.'
            });
        }

        await executar(
            'INSERT INTO clientes (nome, email, senha, perfil) VALUES (?, ?, ?, ?)',
            [
                nome.trim(),
                emailFormatado,
                protegerSenha(senha),
                'vendedor'
            ]
        );

        res.status(201).json({
            mensagem: 'Conta criada com sucesso!'
        });

    } catch (erro) {
        console.error('Erro no cadastro:', erro);
        res.status(500).json({
            erro: 'Não foi possível criar a conta.'
        });
    }
});

app.post('/api/login', async (req, res) => {
    try {
        const { email, senha } = req.body;

        if (!email || !senha) {
            return res.status(400).json({
                erro: 'Informe e-mail e senha.'
            });
        }

        const resultados = await executar(
            'SELECT id, nome, email, senha, perfil FROM clientes WHERE email = ?',
            [email.trim().toLowerCase()]
        );

        if (
            resultados.length === 0 ||
            !verificarSenha(senha, resultados[0].senha)
        ) {
            return res.status(401).json({
                erro: 'E-mail ou senha inválidos.'
            });
        }

        const cliente = resultados[0];

        const usuario = {
            id: cliente.id,
            nome: cliente.nome,
            email: cliente.email,
            perfil: cliente.perfil || 'vendedor'
        };

        const token = crypto.randomBytes(32).toString('hex');

        tokens.set(token, usuario);

        res.json({
            mensagem: 'Login realizado com sucesso!',
            token,
            usuario
        });

    } catch (erro) {
        console.error('Erro no login:', erro);
        res.status(500).json({
            erro: 'Erro ao realizar login.'
        });
    }
});

app.get('/api/clientes', async (req, res) => {
    try {
        const clientes = await executar(
            'SELECT id, nome, email, telefone FROM clientes ORDER BY id DESC'
        );

        res.json(clientes);

    } catch (erro) {
        console.error('Erro ao buscar clientes:', erro);
        res.status(500).json({
            erro: 'Erro ao buscar clientes.'
        });
    }
});

app.post('/api/clientes', async (req, res) => {
    try {
        const { nome, email, telefone } = req.body;

        if (!nome) {
            return res.status(400).json({
                erro: 'Informe o nome do cliente.'
            });
        }

        const resultado = await executar(
            'INSERT INTO clientes (nome, email, telefone) VALUES (?, ?, ?)',
            [nome, email || null, telefone || null]
        );

        res.status(201).json({
            id: resultado.insertId,
            mensagem: 'Cliente cadastrado com sucesso!'
        });

    } catch (erro) {
        console.error('Erro ao cadastrar cliente:', erro);
        res.status(500).json({
            erro: 'Erro ao cadastrar cliente.'
        });
    }
});

app.put('/api/clientes/:id', async (req, res) => {
    try {
        const { nome, email, telefone } = req.body;

        await executar(
            'UPDATE clientes SET nome = ?, email = ?, telefone = ? WHERE id = ?',
            [nome, email || null, telefone || null, req.params.id]
        );

        res.json({
            mensagem: 'Cliente atualizado com sucesso!'
        });

    } catch (erro) {
        console.error('Erro ao atualizar cliente:', erro);
        res.status(500).json({
            erro: 'Erro ao atualizar cliente.'
        });
    }
});

app.delete('/api/clientes/:id', async (req, res) => {
    try {
        await executar(
            'DELETE FROM clientes WHERE id = ?',
            [req.params.id]
        );

        res.json({
            mensagem: 'Cliente excluído com sucesso!'
        });

    } catch (erro) {
        console.error('Erro ao excluir cliente:', erro);
        res.status(500).json({
            erro: 'Erro ao excluir cliente.'
        });
    }
});

app.get('/api/alunos', async (req, res) => {
    try {
        const alunos = await executar('SELECT * FROM alunos');
        res.json(alunos);

    } catch (erro) {
        res.status(500).json({
            erro: 'Erro ao buscar alunos.'
        });
    }
});

async function iniciarServidor() {
    try {
        await new Promise((resolve, reject) => {
            connection.connect(erro => {
                if (erro) reject(erro);
                else resolve();
            });
        });

        console.log('Conectado ao MySQL com sucesso!');

        await executar(`
            CREATE TABLE IF NOT EXISTS alunos (
                id INT AUTO_INCREMENT PRIMARY KEY,
                nome VARCHAR(255) NOT NULL
            )
        `);

        await executar(`
            CREATE TABLE IF NOT EXISTS clientes (
                id INT AUTO_INCREMENT PRIMARY KEY,
                nome VARCHAR(255) NOT NULL,
                email VARCHAR(255),
                senha VARCHAR(255),
                perfil VARCHAR(30) DEFAULT 'vendedor',
                telefone VARCHAR(30)
            )
        `);

        const colunas = await executar('SHOW COLUMNS FROM clientes');

        if (!colunas.some(coluna => coluna.Field === 'email')) {
            await executar('ALTER TABLE clientes ADD COLUMN email VARCHAR(255)');
        }

        if (!colunas.some(coluna => coluna.Field === 'senha')) {
            await executar('ALTER TABLE clientes ADD COLUMN senha VARCHAR(255)');
        }

        if (!colunas.some(coluna => coluna.Field === 'perfil')) {
            await executar(
                "ALTER TABLE clientes ADD COLUMN perfil VARCHAR(30) DEFAULT 'vendedor'"
            );
        }

        if (!colunas.some(coluna => coluna.Field === 'telefone')) {
            await executar('ALTER TABLE clientes ADD COLUMN telefone VARCHAR(30)');
        }

        await executar(`
            CREATE TABLE IF NOT EXISTS produto (
                id_produto BIGINT AUTO_INCREMENT PRIMARY KEY,
                nome VARCHAR(255) NOT NULL,
                tendencia VARCHAR(255),
                novidade BOOLEAN,
                preco_base DECIMAL(10,2) NOT NULL,
                id_loja BIGINT NOT NULL,
                id_categoria BIGINT NOT NULL,
                INDEX idx_produto_categoria (id_categoria)
            )
        `);

        await executar(`
            UPDATE clientes
            SET perfil = 'vendedor'
            WHERE perfil IS NULL OR perfil = ''
        `);

        app.listen(port, () => {
            console.log(`Servidor rodando em http://localhost:${port}/`);
        });

    } catch (erro) {
        console.error('Erro ao iniciar servidor:', erro.message);
    }
}

iniciarServidor();
