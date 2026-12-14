require("dotenv").config();

const express = require("express");
const helmet = require("helmet");
const path = require("path");
const crypto = require("crypto");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const { Pool } = require("pg");

const app = express();
const PORT = process.env.PORT || 3000;
// Credenciais administrativas nunca ficam no código.
const isProduction = process.env.NODE_ENV === "production";
const JWT_SECRET = process.env.JWT_SECRET || (!isProduction ? crypto.randomBytes(32).toString("hex") : "");
const ADMIN_EMAIL = (process.env.ADMIN_EMAIL || "").trim().toLowerCase();
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "";
const validEmail = value => typeof value === "string" && value.length <= 160 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
const validPassword = (value, minimum = 12) => typeof value === "string" && value.length >= minimum && Buffer.byteLength(value, "utf8") <= 72;
const validCustomerPassword = value => typeof value === "string" && value.length >= 12 && Buffer.byteLength(value, "utf8") <= 72 && /[A-Z]/.test(value) && /[a-z]/.test(value) && /[0-9]/.test(value) && /[^A-Za-z0-9]/.test(value);
const inviteHash = code => crypto.createHash("sha256").update(code).digest("hex");

if (JWT_SECRET.length < 32 || (isProduction && (!process.env.DATABASE_URL || !validEmail(ADMIN_EMAIL)))) {
  console.error("Configure JWT_SECRET, DATABASE_URL e ADMIN_EMAIL no ambiente de produção.");
  process.exit(1);
}

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.DATABASE_URL && process.env.DATABASE_URL.includes("localhost")
    ? false
    : (process.env.DATABASE_URL ? { rejectUnauthorized: false } : false)
});

app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
      fontSrc: ["'self'", "https://fonts.gstatic.com", "data:"],
      scriptSrc: ["'self'"],
      imgSrc: ["'self'", "data:", "https:"],
      connectSrc: ["'self'"]
    }
  }
}));
// O perfil aceita uma foto de 1 MiB, ampliada pela codificação base64.
const parseJson = express.json({ limit: "20kb" });
const parseProfileJson = express.json({ limit: "2mb" });
app.use((req, res, next) => {
  const parser = req.method === "PUT" && req.path === "/api/customer/me" ? parseProfileJson : parseJson;
  parser(req, res, next);
});
app.use(express.urlencoded({ extended: false }));
app.use("/api", (req,res,next)=>{res.set("Cache-Control","no-store");next();});

const COOKIE_NAME = "germax_session";
function createToken(employee) {
  return jwt.sign({ id: employee.id, email: employee.email, role: "employee", version: employee.session_version }, JWT_SECRET, { expiresIn: "8h" });
}
function setSession(res, employee) {
  res.cookie(COOKIE_NAME, createToken(employee), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    maxAge: 8 * 60 * 60 * 1000
  });
}
async function requireEmployee(req, res, next) {
  try {
    const token = req.cookies?.[COOKIE_NAME] || req.headers.authorization?.replace(/^Bearer\s+/i, "");
    if (!token) return res.status(401).json({ error: "Faça login para acessar." });
    const payload = jwt.verify(token, JWT_SECRET);
    if (payload.role !== "employee" || !Number.isInteger(payload.version)) return res.status(401).json({ error: "Sessão inválida." });
    const result = await pool.query("SELECT id, name, email, role, session_version FROM employees WHERE id = $1 AND active = TRUE", [payload.id]);
    if (!result.rowCount || result.rows[0].session_version !== payload.version) return res.status(401).json({ error: "Acesso encerrado. Entre novamente ou procure o administrador." });
    req.employee = result.rows[0];
    next();
  } catch {
    return res.status(401).json({ error: "Sessão expirada. Entre novamente." });
  }
}

function requireAdmin(req, res, next) {
  if (req.employee.role !== "admin") return res.status(403).json({error: "Somente o administrador principal pode gerenciar acessos."});
  next();
}

// Cookie parser simples, sem dependência extra.
app.use((req, res, next) => {
  req.cookies = Object.create(null);
  (req.headers.cookie || "").split(";").forEach(part => {
    const index = part.indexOf("=");
    if (index > -1) {
      try { req.cookies[part.slice(0, index).trim()] = decodeURIComponent(part.slice(index + 1).trim()); }
      catch { /* Ignora cookies com codificação inválida. */ }
    }
  });
  next();
});

async function initializeDatabase() {
  // O site e a assistente de perguntas frequentes podem ser testados localmente
  // sem PostgreSQL. Recursos de cadastro, login e solicitações exigem o banco.
  if (!process.env.DATABASE_URL) {
    console.warn("DATABASE_URL não configurada: modo local sem banco. Chat e páginas públicas estão disponíveis; cadastros e formulários ficam desativados até conectar o PostgreSQL.");
    return;
  }
  await pool.query(`
    CREATE TABLE IF NOT EXISTS employees (
      id UUID PRIMARY KEY,
      name VARCHAR(120) NOT NULL,
      email VARCHAR(160) NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    ALTER TABLE employees ADD COLUMN IF NOT EXISTS role VARCHAR(20) NOT NULL DEFAULT 'employee';
    ALTER TABLE employees ADD COLUMN IF NOT EXISTS active BOOLEAN NOT NULL DEFAULT FALSE;
    ALTER TABLE employees ADD COLUMN IF NOT EXISTS session_version INTEGER NOT NULL DEFAULT 0;
    CREATE UNIQUE INDEX IF NOT EXISTS employees_single_admin ON employees(role) WHERE role = 'admin';
    CREATE TABLE IF NOT EXISTS employee_invites (
      email VARCHAR(160) PRIMARY KEY,
      code_hash CHAR(64) NOT NULL,
      expires_at TIMESTAMPTZ NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS customers (
      id UUID PRIMARY KEY, name VARCHAR(120) NOT NULL, email VARCHAR(160) NOT NULL UNIQUE,
      password_hash TEXT NOT NULL, phone VARCHAR(40) DEFAULT '', birthdate DATE,
      bio VARCHAR(500) DEFAULT '', avatar_data TEXT DEFAULT '', created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS requests (
      id BIGSERIAL PRIMARY KEY,
      name VARCHAR(120) NOT NULL,
      email VARCHAR(160) NOT NULL,
      phone VARCHAR(40) NOT NULL,
      type VARCHAR(100) NOT NULL,
      message TEXT NOT NULL,
      status VARCHAR(30) NOT NULL DEFAULT 'Nova',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);
  const existing = await pool.query("SELECT email FROM employees WHERE role='admin'");
  if (existing.rowCount) {
    if (ADMIN_EMAIL && existing.rows[0].email !== ADMIN_EMAIL) throw new Error("ADMIN_EMAIL não corresponde ao administrador existente.");
    if (ADMIN_EMAIL) await pool.query("UPDATE employees SET name=$1 WHERE role='admin' AND email=$2", ["Gercimar Alves da Cruz", ADMIN_EMAIL]);
    return;
  }
  if (!validEmail(ADMIN_EMAIL) || !validPassword(ADMIN_PASSWORD, 12)) {
    throw new Error("Defina ADMIN_EMAIL e ADMIN_PASSWORD (12 caracteres ou mais, até 72 bytes) para criar o administrador principal.");
  }
  const hash = await bcrypt.hash(ADMIN_PASSWORD, 12);
  // Não promover silenciosamente uma conta anterior; nome de administrador é reservado.
  await pool.query("INSERT INTO employees(id,name,email,password_hash,role,active) VALUES($1,$2,$3,$4,'admin',TRUE)",
    [crypto.randomUUID(), "Gercimar Alves da Cruz", ADMIN_EMAIL, hash]);
}


// Assistente GERMAX com IA. A chave fica exclusivamente no servidor/Render.
const assistantRequests = new Map();
app.post("/api/assistant/chat", async (req, res) => {
  try {
    const apiKey = process.env.OPENAI_API_KEY;
    // Respostas locais para dúvidas frequentes enquanto a chave de IA não estiver configurada.
    // Com OPENAI_API_KEY configurada, as mensagens seguem para a IA de verdade.
    if (!apiKey) {
      const message = typeof req.body?.message === "string" ? req.body.message.trim() : "";
      if (!message) return res.status(400).json({ error: "Digite sua dúvida para continuar." });
      if (message.length > 1200) return res.status(400).json({ error: "Sua mensagem deve ter até 1.200 caracteres." });
      const q = message.toLocaleLowerCase("pt-BR");
      let answer = "Posso ajudar com informações gerais sobre o site e o processo de cotação. Para uma orientação específica, fale com a equipe GERMAX pelo WhatsApp (66) 98426-1760 ou pelos canais da página Contato.";
      if (/cota[cç][aã]o|or[cç]amento|pre[cç]o|valor/.test(q)) answer = "Para solicitar uma cotação, entre em 'Fazer cotação', preencha seus dados básicos, escolha o tipo de seguro e informe sua cidade. A equipe GERMAX entrará em contato para entender sua necessidade e orientar sobre as opções. O envio do pedido não significa contratação nem garante preço ou cobertura.";
      else if (/quais.*seguro|tipos.*seguro|modalidades|seguro.*tem/.test(q)) answer = "O site apresenta opções para automóvel, motocicleta, vida, residência, empresas, saúde, agronegócio e outras necessidades. A disponibilidade e as condições dependem da análise da solicitação e das regras de cada seguradora.";
      else if (/franquia/.test(q)) answer = "Franquia é a participação prevista no contrato que pode ficar a cargo do segurado em determinadas situações de sinistro. Valor, aplicação e exceções variam conforme o seguro e a apólice.";
      else if (/contato|whats|telefone|email|e-mail|endereco|endereço/.test(q)) answer = "Você pode falar com a GERMAX pelo WhatsApp (66) 98426-1760, pelo e-mail germaxcorretora@outlook.com ou pelos canais da página Contato. O escritório fica na Avenida Canaã, Centro, Confresa-MT, no prédio do Santander, 1º piso.";
      else if (/funciona|como.*site|navegar|p[aá]gina/.test(q)) answer = "Use o menu superior para conhecer a GERMAX, consultar as modalidades de seguro e acessar Contato. Em cada página de modalidade você encontra explicações gerais; para avaliar seu caso, solicite uma cotação.";
      return res.json({ answer, mode: "faq" });
    }

    const ip = req.ip || req.socket.remoteAddress || "unknown";
    const now = Date.now();
    const recent = (assistantRequests.get(ip) || []).filter(t => now - t < 60_000);
    if (recent.length >= 12) return res.status(429).json({ error: "Você enviou muitas mensagens em pouco tempo. Aguarde um minuto e tente novamente." });
    recent.push(now); assistantRequests.set(ip, recent);

    const message = typeof req.body?.message === "string" ? req.body.message.trim() : "";
    const history = Array.isArray(req.body?.history) ? req.body.history.slice(-8) : [];
    if (!message) return res.status(400).json({ error: "Digite sua dúvida para continuar." });
    if (message.length > 1200) return res.status(400).json({ error: "Sua mensagem deve ter até 1.200 caracteres." });

    const safeHistory = history
      .filter(item => item && ["user","assistant"].includes(item.role) && typeof item.content === "string")
      .map(item => ({ role: item.role, content: item.content.slice(0, 1200) }));
    const input = [...safeHistory, { role: "user", content: message }];
    const instructions = `Você é a GERMAX Inteligente, assistente virtual do site GERMAX Administradora de Seguros, no Brasil. Responda sempre em português brasileiro, com cordialidade, clareza e sem repetir frases. Ajude a explicar de forma geral os conceitos de seguro, categorias do site (automóvel, motocicleta, vida, residencial, empresarial, saúde, rural e outros), como solicitar uma cotação e como funciona o contato com a equipe. Não invente produtos, preços, seguradoras parceiras, coberturas, prazos, endereços, condições contratuais ou políticas internas. Explique que coberturas, limites, franquias, carências, exclusões, aceitação e disponibilidade dependem da proposta, apólice e seguradora. Não prometa que um evento será coberto nem dê aconselhamento jurídico, médico ou financeiro. Se a pergunta exigir dados específicos da cotação ou da apólice, oriente a pessoa a falar com a equipe GERMAX pela central de cotações ou telefone (66) 98426-1760. Nunca peça senha, cartão, documentos sensíveis ou dados bancários no chat. Se não souber, diga com transparência. Seja útil e objetivo, usando listas curtas quando ajudarem.`;
    const response = await fetch("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: { "Authorization": `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: process.env.OPENAI_MODEL || "gpt-4.1-mini",
        instructions,
        input,
        max_output_tokens: 450
      })
    });
    const data = await response.json();
    if (!response.ok) {
      console.error("Erro no provedor de IA:", data.error?.message || response.status);
      return res.status(502).json({ error: "Não consegui responder agora. Tente novamente em instantes." });
    }
    const answer = data.output_text || (data.output || []).flatMap(item => item.content || []).filter(item => item.type === "output_text").map(item => item.text).join("\n");
    if (!answer) return res.status(502).json({ error: "Não recebi uma resposta. Tente novamente." });
    res.json({ answer });
  } catch (error) {
    console.error("Falha no assistente GERMAX:", error.message);
    res.status(500).json({ error: "O assistente encontrou um problema. Tente novamente." });
  }
});


app.get("/api/health", async (req, res) => {
  try { if (process.env.DATABASE_URL) await pool.query("SELECT 1");
    res.json({status:"ok",service:"GERMAX",database:Boolean(process.env.DATABASE_URL),assistant:process.env.OPENAI_API_KEY?"openai":"faq"});
  } catch {res.status(503).json({status:"unavailable",service:"GERMAX"});}
});


// Sem banco, não tente acessar um PostgreSQL inexistente.
app.use(["/api/customer", "/api/auth", "/api/requests", "/api/admin"], (req, res, next) => {
  if (!process.env.DATABASE_URL && !req.path.match(/^\/logout\/?$/)) {
    return res.status(503).json({ error: "Este recurso precisa do banco de dados GERMAX configurado." });
  }
  next();
});

function setCustomerSession(res, customer) {
  res.cookie("germax_customer", jwt.sign({ id: customer.id, role: "customer" }, JWT_SECRET, { expiresIn: "30d" }), {
    httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", maxAge: 30 * 86400000
  });
}
async function requireCustomer(req,res,next) {
  try {
    const payload=jwt.verify(req.cookies?.germax_customer || "",JWT_SECRET);
    if (payload.role !== "customer") return res.status(401).json({error:"Entre na sua conta para continuar."});
    const r=await pool.query("SELECT id,name,email,phone,birthdate,bio,avatar_data,created_at FROM customers WHERE id=$1",[payload.id]);
    if(!r.rowCount) return res.status(401).json({error:"Conta não encontrada."});
    req.customer=r.rows[0]; next();
  } catch { return res.status(401).json({error:"Entre na sua conta para continuar."}); }
}
app.post("/api/customer/register",async(req,res)=>{
  try {
    const {name,email,password}=req.body||{};
    if(![name,email,password].every(v=>typeof v==="string"&&v.trim())) return res.status(400).json({error:"Preencha todos os campos."});
    if(name.length>120||email.length>160||!validCustomerPassword(password)) return res.status(400).json({error:"Crie uma senha forte com pelo menos 12 caracteres, incluindo maiúscula, minúscula, número e símbolo (máximo de 72 bytes)."});
    const id=crypto.randomUUID(), hash=await bcrypt.hash(password,12);
    const r=await pool.query("INSERT INTO customers(id,name,email,password_hash) VALUES($1,$2,$3,$4) RETURNING id,name,email,phone,birthdate,bio,avatar_data,created_at",[id,name.trim(),email.trim().toLowerCase(),hash]);
    setCustomerSession(res,r.rows[0]); res.status(201).json({customer:r.rows[0]});
  } catch(e) { if(e.code==="23505") return res.status(409).json({error:"Este e-mail já está cadastrado."}); console.error(e); res.status(500).json({error:"Não foi possível criar a conta."}); }
});
app.post("/api/customer/login",async(req,res)=>{
  try {
    const {email,password}=req.body||{};
    const r=await pool.query("SELECT * FROM customers WHERE email=$1",[String(email||"").trim().toLowerCase()]);
    if(!r.rowCount||!(await bcrypt.compare(String(password||""),r.rows[0].password_hash))) return res.status(401).json({error:"E-mail ou senha incorretos."});
    setCustomerSession(res,r.rows[0]); res.json({message:"Login realizado."});
  } catch(e){console.error(e);res.status(500).json({error:"Não foi possível entrar."});}
});
app.get("/api/customer/me",requireCustomer,(req,res)=>res.json({customer:req.customer}));
app.put("/api/customer/me",requireCustomer,async(req,res)=>{
  try {
    const {name,phone,birthdate,bio,avatarData}=req.body||{};
    if(typeof name!=="string"||!name.trim()||name.length>120) return res.status(400).json({error:"Informe um nome válido."});
    if(bio&&bio.length>500) return res.status(400).json({error:"A biografia deve ter até 500 caracteres."});
    if(avatarData&&(typeof avatarData!=="string"||!/^data:image\/(?:png|jpeg|gif|webp|avif|bmp|x-icon|vnd\.microsoft\.icon);base64,/i.test(avatarData)||avatarData.length>1500000)) return res.status(400).json({error:"Use uma imagem de até aproximadamente 1 MB."});
    const r=await pool.query("UPDATE customers SET name=$1,phone=$2,birthdate=$3,bio=$4,avatar_data=COALESCE($5,avatar_data) WHERE id=$6 RETURNING id,name,email,phone,birthdate,bio,avatar_data,created_at",[name.trim(),phone||"",birthdate||null,bio||"",avatarData||null,req.customer.id]);
    res.json({customer:r.rows[0]});
  }catch(e){console.error(e);res.status(500).json({error:"Não foi possível salvar o perfil."});}
});
app.post("/api/customer/logout",(req,res)=>{res.clearCookie("germax_customer",{httpOnly:true,secure:process.env.NODE_ENV==="production",sameSite:"lax"});res.json({message:"Sessão encerrada."});});

async function requireQuoteAccess(req, res, next) {
  try {
    const employeeToken = req.cookies?.[COOKIE_NAME];
    if (employeeToken) {
      const payload = jwt.verify(employeeToken, JWT_SECRET);
      if (payload.role === "employee" && Number.isInteger(payload.version)) {
        const r = await pool.query("SELECT id,session_version FROM employees WHERE id=$1 AND active=TRUE", [payload.id]);
        if (r.rowCount && r.rows[0].session_version === payload.version) return next();
      }
    }
    const customerToken = req.cookies?.germax_customer;
    if (customerToken) {
      const payload = jwt.verify(customerToken, JWT_SECRET);
      if (payload.role === "customer") {
        const r = await pool.query("SELECT id FROM customers WHERE id=$1", [payload.id]);
        if (r.rowCount) return next();
      }
    }
  } catch {}
  return res.status(401).json({error:"Faça login para enviar uma cotação."});
}
app.post("/api/requests", requireQuoteAccess, async (req, res) => {
  try {
    const { name, email, phone, type, message } = req.body || {};
    if (![name, email, phone, type, message].every(value => typeof value === "string" && value.trim())) {
      return res.status(400).json({ error: "Preencha todos os campos." });
    }
    if (name.length > 120 || email.length > 160 || phone.length > 40 || type.length > 100 || message.length > 3000) {
      return res.status(400).json({ error: "Um ou mais campos excederam o limite permitido." });
    }
    await pool.query(
      "INSERT INTO requests (name,email,phone,type,message) VALUES ($1,$2,$3,$4,$5)",
      [name.trim(), email.trim().toLowerCase(), phone.trim(), type.trim(), message.trim()]
    );
    res.status(201).json({ message: "Solicitação recebida." });
  } catch (error) {
    console.error("Erro ao salvar solicitação:", error.message);
    res.status(500).json({ error: "Não foi possível salvar sua solicitação agora." });
  }
});

// Limita tentativas por IP, sem armazenar senhas ou códigos nos logs.
const attempts = new Map();
function limitAuth(req, res, next) {
  const now = Date.now();
  for (const [key, entry] of attempts) if (entry.until <= now) attempts.delete(key);
  const key = req.ip || req.socket.remoteAddress || "unknown";
  const entry = attempts.get(key) || {count:0,until:now+15*60*1000};
  if (entry.count >= 20) return res.status(429).json({error:"Muitas tentativas. Aguarde 15 minutos."});
  if (attempts.size >= 10000 && !attempts.has(key)) return res.status(429).json({error:"Tente novamente em instantes."});
  entry.count++; attempts.set(key,entry); next();
}
if (isProduction && process.env.RENDER === "true") app.set("trust proxy", 1);
app.post("/api/auth/register", limitAuth, async (req, res) => {
  const { name, email, password, inviteCode } = req.body || {};
  if (typeof name !== "string" || !name.trim() || name.length > 120 || !validEmail(email) || !validPassword(password,12) || typeof inviteCode !== "string" || inviteCode.length > 100)
    return res.status(400).json({error:"Informe nome, e-mail, senha com pelo menos 12 caracteres e o código individual."});
  const normalized = email.trim().toLowerCase();
  const code = inviteHash(inviteCode.trim());
  if (normalized === ADMIN_EMAIL) return res.status(403).json({error:"Este e-mail é reservado."});
  let client;
  try {
    const passwordHash = await bcrypt.hash(password, 12);
    client = await pool.connect();
    await client.query("BEGIN");
    const invite = await client.query("DELETE FROM employee_invites WHERE email=$1 AND code_hash=$2 AND expires_at > NOW() RETURNING email", [normalized,code]);
    if (!invite.rowCount) {await client.query("ROLLBACK");return res.status(403).json({error:"Convite inválido, vencido ou já utilizado."});}
    const result = await client.query(`INSERT INTO employees(id,name,email,password_hash,role,active)
      VALUES($1,$2,$3,$4,'employee',TRUE)
      ON CONFLICT(email) DO UPDATE SET name=EXCLUDED.name,password_hash=EXCLUDED.password_hash,active=TRUE,session_version=employees.session_version+1
      WHERE employees.role='employee' AND employees.active=FALSE RETURNING id,name,email`,
      [crypto.randomUUID(),name.trim(),normalized,passwordHash]);
    if (!result.rowCount) {await client.query("ROLLBACK");return res.status(409).json({error:"Já existe um acesso ativo para este e-mail."});}
    await client.query("COMMIT");
    res.status(201).json({message:"Acesso criado. Entre com seu e-mail e senha."});
  } catch (error) {
    if (client) await client.query("ROLLBACK").catch(()=>{});
    console.error("Falha ao cadastrar funcionário:",error.code||"erro");
    res.status(500).json({error:"Não foi possível criar o acesso."});
  } finally {if(client)client.release();}
});

app.post("/api/auth/login", limitAuth, async (req, res) => {
  try {
    const { email, password } = req.body || {};
    if (!validEmail(email) || !validPassword(password,1)) return res.status(400).json({error:"Informe e-mail e senha válidos."});
    const result = await pool.query("SELECT id,name,email,password_hash,role,session_version FROM employees WHERE email=$1 AND active=TRUE",[email.trim().toLowerCase()]);
    if (!result.rowCount || !(await bcrypt.compare(password,result.rows[0].password_hash))) return res.status(401).json({error:"E-mail ou senha incorretos, ou acesso desativado."});
    setSession(res,result.rows[0]);
    res.json({message:"Login realizado."});
  }catch(error){console.error("Falha ao entrar:",error.code||"erro");res.status(500).json({error:"Não foi possível entrar agora."});}
});

app.get("/api/auth/me",requireEmployee,(req,res)=>res.json({employee:{name:req.employee.name,email:req.employee.email,role:req.employee.role}}));

app.get("/api/admin/team",requireEmployee,requireAdmin,async(req,res,next)=>{
  try {
    const team=await pool.query("SELECT id,name,email,active,created_at FROM employees WHERE role='employee' ORDER BY active DESC,name");
    const invites=await pool.query("SELECT email,expires_at FROM employee_invites WHERE expires_at>NOW() ORDER BY expires_at");
    res.json({employees:team.rows,invites:invites.rows});
  }catch(e){next(e);}
});
app.post("/api/admin/invites",requireEmployee,requireAdmin,async(req,res,next)=>{
  const email=typeof req.body?.email==="string"?req.body.email.trim().toLowerCase():"";
  if(!validEmail(email)||email===ADMIN_EMAIL)return res.status(400).json({error:"Informe um e-mail válido de funcionário."});
  try{
    const account=await pool.query("SELECT role,active FROM employees WHERE email=$1",[email]);
    if(account.rowCount&&(account.rows[0].active||account.rows[0].role==='admin'))return res.status(409).json({error:"Este e-mail já possui acesso ativo."});
    const code=crypto.randomBytes(18).toString("hex");
    const saved=await pool.query(`INSERT INTO employee_invites(email,code_hash,expires_at) VALUES($1,$2,NOW()+INTERVAL '7 days')
      ON CONFLICT(email) DO UPDATE SET code_hash=EXCLUDED.code_hash,expires_at=EXCLUDED.expires_at,created_at=NOW()
      RETURNING expires_at`,[email,inviteHash(code)]);
    res.status(201).json({email,code,expires_at:saved.rows[0].expires_at});
  }catch(e){next(e);}
});
app.delete("/api/admin/invites/:email",requireEmployee,requireAdmin,async(req,res,next)=>{
  try{await pool.query("DELETE FROM employee_invites WHERE email=$1",[req.params.email]);res.json({message:"Convite cancelado."});}catch(e){next(e);}
});
app.patch("/api/admin/team/:id/revoke",requireEmployee,requireAdmin,async(req,res,next)=>{
  if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(req.params.id))return res.status(400).json({error:"Identificador inválido."});
  let client;
  try{
    client=await pool.connect();await client.query("BEGIN");
    const user=await client.query("SELECT email FROM employees WHERE id=$1 AND role='employee'",[req.params.id]);
    if(!user.rowCount){await client.query("ROLLBACK");return res.status(404).json({error:"Funcionário não encontrado."});}
    await client.query("DELETE FROM employee_invites WHERE email=$1",[user.rows[0].email]);
    await client.query("UPDATE employees SET active=FALSE,session_version=session_version+1 WHERE id=$1 AND role='employee'",[req.params.id]);
    await client.query("COMMIT");res.json({message:"Acesso revogado."});
  }catch(e){if(client)await client.query("ROLLBACK").catch(()=>{});next(e);}finally{if(client)client.release();}
});

app.post("/api/auth/logout", (req, res) => {
  res.clearCookie(COOKIE_NAME, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "strict" });
  res.json({ message: "Sessão encerrada." });
});

app.get("/api/requests", requireEmployee, async (req, res) => {
  try {
    const cursor = req.query.before;
    if (cursor !== undefined && (typeof cursor !== "string" || !/^[1-9][0-9]{0,18}$/.test(cursor))) return res.status(400).json({error:"Página inválida."});
    const result = await pool.query("SELECT id,name,email,phone,type,message,status,created_at FROM requests WHERE ($1::bigint IS NULL OR id<$1::bigint) ORDER BY id DESC LIMIT 51",[cursor||null]);
    const requests=result.rows.slice(0,50);
    res.json({employee:{name:req.employee.name,role:req.employee.role},requests,nextCursor:result.rows.length>50?requests[49].id:null});
  } catch (error) {
    console.error("Erro ao listar solicitações:", error.message);
    res.status(500).json({ error: "Não foi possível carregar as solicitações." });
  }
});

app.patch("/api/requests/:id/status", requireEmployee, async (req, res) => {
  const allowed = ["Nova", "Em atendimento", "Concluída"];
  const { status } = req.body || {};
  if (!allowed.includes(status)) return res.status(400).json({ error: "Status inválido." });
  try {
    const result = await pool.query("UPDATE requests SET status = $1 WHERE id = $2 RETURNING id,status", [status, req.params.id]);
    if (!result.rowCount) return res.status(404).json({ error: "Solicitação não encontrada." });
    res.json(result.rows[0]);
  } catch (error) {
    console.error("Erro ao atualizar solicitação:", error.message);
    res.status(500).json({ error: "Não foi possível atualizar." });
  }
});

// Portão de entrada: nenhuma página interna é servida sem uma sessão válida.
// A página de funcionários aceita somente contas employee/admin; clientes usam /conta.html.
async function identifyWebSession(req) {
  try {
    const employeeToken = req.cookies?.[COOKIE_NAME];
    if (employeeToken) {
      const payload = jwt.verify(employeeToken, JWT_SECRET);
      if (payload.role === "employee" && Number.isInteger(payload.version) && process.env.DATABASE_URL) {
        const r = await pool.query("SELECT id,name,email,role,session_version FROM employees WHERE id=$1 AND active=TRUE", [payload.id]);
        if (r.rowCount && r.rows[0].session_version === payload.version) return { role: r.rows[0].role === "admin" ? "admin" : "employee" };
      }
    }
  } catch {}
  try {
    const customerToken = req.cookies?.germax_customer;
    if (customerToken) {
      const payload = jwt.verify(customerToken, JWT_SECRET);
      if (payload.role === "customer" && process.env.DATABASE_URL) {
        const r = await pool.query("SELECT id FROM customers WHERE id=$1", [payload.id]);
        if (r.rowCount) return { role: "customer" };
      }
    }
  } catch {}
  return null;
}
app.use(async (req, res, next) => {
  if (req.method !== "GET" && req.method !== "HEAD") return next();
  let pathname;
  try { pathname = decodeURIComponent((req.path || "/").replace(/\\/g, "/")); }
  catch { return res.status(400).send("Endereço inválido."); }
  // O diretório público nunca é a página inicial pública: a rota raiz passa pelo portão.
  const page = pathname === "/" ? "/index.html" : pathname;
  const isHtmlPage = page.endsWith(".html") || page === "/index.html" || !path.extname(page);
  if (!isHtmlPage) return next();
  const publicPages = ["/login.html", "/conta.html", "/404.html"];
  const session = await identifyWebSession(req);
  if (publicPages.includes(page)) {
    if (page === "/login.html" && session) return res.redirect(session.role === "employee" || session.role === "admin" ? "/funcionarios.html" : "/index.html");
    if (page === "/conta.html" && (session?.role === "employee" || session?.role === "admin")) return res.redirect("/funcionarios.html");
    return next();
  }
  if (!session) return res.redirect(302, "/login.html");
  if (page === "/funcionarios.html" && session.role !== "employee" && session.role !== "admin") return res.redirect("/index.html");
  if ((session.role === "employee" || session.role === "admin") && page === "/index.html") return res.redirect("/funcionarios.html");
  return next();
});

app.use("/assets", express.static(path.join(__dirname, "assets"), { maxAge: "1d" }));
app.use(express.static(path.join(__dirname, "public"), { extensions: ["html"] }));
app.use("/api", (req, res) => res.status(404).json({ error: "Recurso não encontrado." }));
app.use((req, res) => res.status(404).sendFile(path.join(__dirname, "public", "404.html")));
app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  if (err.type === "entity.too.large") return res.status(413).json({ error: "O tamanho dos dados excede o limite permitido." });
  if (err.type === "entity.parse.failed") return res.status(400).json({ error: "Dados inválidos." });
  console.error("Erro na requisição:", err.message);
  res.status(500).json({ error: "Não foi possível concluir a solicitação." });
});

initializeDatabase()
  .then(() => {
    app.listen(PORT, "0.0.0.0", () => console.log(`GERMAX rodando na porta ${PORT}`));
  })
  .catch(error => {
    console.error("Falha ao iniciar o GERMAX:", error.message);
    process.exit(1);
  });
