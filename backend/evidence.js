import {createHash, randomUUID} from "node:crypto";
import mysql from "mysql2/promise";

const table = "aerotest_evidence_verification";
const ddl = `CREATE TABLE IF NOT EXISTS ${table} (
  verification_id VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
  execution_id VARCHAR(100) NOT NULL, run_id VARCHAR(100) NOT NULL,
  dataset VARCHAR(255) NOT NULL, browser VARCHAR(30) NOT NULL, status VARCHAR(20) NOT NULL,
  screenshot_path VARCHAR(1000) NOT NULL, screenshot_sha256 CHAR(64) NOT NULL,
  reviewer VARCHAR(200) NOT NULL, created_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin`;
export function settings(env = process.env) {
  const {MYSQL_HOST:host, MYSQL_DATABASE:database, MYSQL_USER:user, MYSQL_PASSWORD:password}=env;
  const port = Number(env.MYSQL_PORT || 3306);
  if (!database || !user || !Number.isInteger(port) || port<1 || port>65535 ||
      (!host || !password)) return null;
  const ca = env.MYSQL_SSL_CA?.replaceAll("\\n","\n");
  return {database,user,password,connectTimeout:6000,flags:"-LOCAL_FILES",
    host,port,ssl:{rejectUnauthorized:true,verifyIdentity:true,...(ca?{ca}:{})}};
}

export function evidenceRow(runId, dataset, status, path, png) {
  if(!png?.subarray(0,8).equals(Buffer.from("89504e470d0a1a0a","hex"))) throw Error("PNG required");
  return {
    verification_id:randomUUID(), execution_id:randomUUID(), run_id:runId,
    dataset, browser:"Chromium", status, screenshot_path:path,
    screenshot_sha256:createHash("sha256").update(png).digest("hex"), reviewer:"automated readback"
  };
}

async function ensureTable(db) {
  try {await db.query({sql:`SELECT verification_id FROM ${table} LIMIT 0`,timeout:4000});}
  catch(e){if(e.code!=="ER_NO_SUCH_TABLE")throw e;await db.query({sql:ddl,timeout:5000});}
}

async function engine(db) {
  const [rows] = await db.query({sql:"SELECT VERSION() AS version",timeout:4000});
  return /tidb/i.test(rows[0].version) ? "TiDB Cloud (MySQL-compatible)" : "MySQL protocol";
}

export async function probe(env=process.env) {
  const config=settings(env);
  if(!config) return "missing configuration";
  const db=await mysql.createConnection(config);
  try {
    await ensureTable(db);
    await db.query({sql:`SELECT execution_id,run_id,dataset,browser,status,screenshot_path,screenshot_sha256,reviewer FROM ${table} LIMIT 0`,timeout:4000});
    return (await engine(db)) + " · TLS and table access verified";
  } finally {db.destroy();}
}

export async function persist(rows, env=process.env) {
  const config=settings(env);
  if(!config || !rows.length)throw Error("Missing configuration or observations");
  const db=await mysql.createConnection(config);
  const query=(sql,values=[])=>db.execute({sql,values,timeout:4000});
  try {
    await ensureTable(db);
    const keys=["verification_id","execution_id","run_id","dataset","browser","status","screenshot_path","screenshot_sha256","reviewer"];
    const cols=keys.join(",");
    await db.beginTransaction();
    for(const row of rows){
      await query(`INSERT INTO ${table} (${cols}) VALUES (${keys.map(()=>"?").join(",")})`,keys.map(k=>row[k]));
    }
    await db.commit();
    const verified=[];
    for (const row of rows){
      const [found]=await query(`SELECT ${cols} FROM ${table} WHERE verification_id=?`,[row.verification_id]);
      if(found.length!==1 || keys.some(k=>found[0][k]!==row[k]))throw Error("Readback mismatch");
      verified.push(found[0]);
    }
    return {engine:await engine(db),records:verified};
  } catch(err) {
    await db.rollback().catch(()=>{});
    throw err;
  } finally {db.destroy();}
}

export async function diagnose(env=process.env) {
  const host=env.MYSQL_HOST?.trim().toLowerCase();
  if (env.VERCEL && /^(?:localhost[.]?|127(?:[.]\d+){3}|0[.]0[.]0[.]0|::1|\[::1\])$/.test(host))
    return "Local address. Vercel needs the hosted database hostname.";
  if (host?.includes("://"))return "Use the database hostname without a connection URL.";
  try {return await probe(env);}
  catch (error) {
    const hints={
      ECONNREFUSED:"Connection refused. Check that the server is running and the port accepts MySQL.",
      ENOTFOUND:"The database hostname could not be resolved.",
      ETIMEDOUT:"Connection timed out. Check network access from Vercel.",
      ER_ACCESS_DENIED_ERROR:"Database login denied. Check the user and password.",
      ER_BAD_DB_ERROR:"Database not found. Create it or correct MYSQL_DATABASE.",
      ER_TABLEACCESS_DENIED_ERROR:"Check SELECT and CREATE permissions on the evidence table.",
      HANDSHAKE_SSL_ERROR:"TLS verification failed. Check the hostname and issuing CA."
    };
    return hints[error.code] || "Database unavailable. Check TLS, network access and table schema.";
  }
}
