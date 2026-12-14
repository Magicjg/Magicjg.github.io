import { authenticatedUserId, adminClient } from "../_shared/supabase.ts";
import { jsonResponse, preflightResponse } from "../_shared/http.ts";
import { type Alert, deliver, messageFor, validEndpoint, validKeys } from "../_shared/push.ts";

async function dispatch() {
  const db = adminClient();
  const { data, error } = await db.rpc("radar_claim_alerts");
  if (error) return Response.json({error:"No se pudo consultar la cola."}, {status:500});
  const jobs = data as Alert[];
  let sent = 0, expired = 0;
  for (let i = 0; i < jobs.length; i += 6) {
    await Promise.all(jobs.slice(i,i+6).map(async job => {
      try {
        const result = await deliver(job, messageFor(job));
        if (result === "expired") {
          const {error} = await db.from("radar_devices").delete().eq("id",job.device);
          if (!error) expired++;
        } else if (result === "sent") {
          const {error} = await db.from("radar_alerts").delete().eq("id",job.job);
          if (!error) sent++;
        }
      } catch { /* Leased rows are retried without logging private endpoints. */ }
    }));
  }
  return Response.json({sent,expired,retry:jobs.length-sent-expired});
}

Deno.serve(async request => {
  if (request.method === "OPTIONS") return preflightResponse(request);
  const reply = (data: unknown, status = 200) => jsonResponse(request, data, status);
  if (request.method !== "POST") return reply({error:"Usa POST."},405);
  const cron = Deno.env.get("CRON_SECRET");
  if (cron && request.headers.get("authorization") === "Bearer " + cron) return await dispatch();
  let user: string;
  try { user = await authenticatedUserId(request); }
  catch { return reply({error:"Necesitas una cuenta aprobada."},403); }
  try {
    const {action, subscription} = await request.json();
    const endpoint = subscription?.endpoint;
    const db = adminClient();
    if (action === "status" && !endpoint) return reply({enabled:false, key:Deno.env.get("RADAR_VAPID_PUBLIC")});
    if (!validEndpoint(endpoint)) return reply({error:"Servicio de notificaciones no compatible."},400);
    const mine = () => db.from("radar_devices").select("*").eq("user_id",user).eq("endpoint",endpoint);
    if (action === "status") {
      const {data,error} = await mine().maybeSingle();
      if (error) throw error;
      return reply({enabled:!!data, key:Deno.env.get("RADAR_VAPID_PUBLIC")});
    }
    if (action === "enable") {
      const d = {endpoint,p256dh:subscription.keys?.p256dh,auth_key:subscription.keys?.auth};
      if (!await validKeys(d)) return reply({error:"Suscripción no válida."},400);
      const {error} = await db.rpc("radar_subscribe",{member:user,url:endpoint,dh:d.p256dh,secret_key:d.auth_key});
      if (error) return reply({error:"No se pudo vincular el dispositivo. Revisa el límite de 10 por cuenta."},409);
      return reply({enabled:true});
    }
    if (action === "disable") {
      const {error} = await db.from("radar_devices").delete().eq("user_id",user).eq("endpoint",endpoint);
      if (error) throw error;
      return reply({enabled:false});
    }
    if (action === "test") {
      const cutoff = new Date(Date.now()-60000).toISOString();
      const {data,error} = await db.from("radar_devices").update({last_test:new Date().toISOString()})
        .eq("user_id",user).eq("endpoint",endpoint).or("last_test.is.null,last_test.lt."+cutoff)
        .select("*").maybeSingle();
      if (error) throw error;
      if (!data) return reply({error:"Activa los avisos y espera un minuto entre pruebas."},429);
      const result = await deliver(data,{title:"Radar de Precios AJ",body:"Prueba de notificaciones. Ya puedes recibir avisos de bajadas.",tag:"radar-test"});
      if (result === "expired") {
        await db.from("radar_devices").delete().eq("id",data.id);
        return reply({error:"La suscripción caducó. Vuelve a activar los avisos."},410);
      }
      if (result !== "sent") throw new Error();
      return reply({sent:true});
    }
    return reply({error:"Acción no válida."},400);
  } catch {
    return reply({error:"No se pudo completar la operación. Intenta de nuevo."},502);
  }
});
