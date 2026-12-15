importScripts("./vendor/qpdf.js");

self.onmessage = async ({data:{file,password,unlock}}) => {
  let invalid = false;
  // This Emscripten build binds console.error when Module is instantiated.
  console.error = line => { if (/invalid password/i.test(line)) invalid = true; };
  try {
    const pdf = await Module({
      noInitialRun:true,
      locateFile:() => new URL("./vendor/qpdf.wasm",self.location.href).href
    });
    const input = "/source.pdf", output = "/copy.pdf";
    pdf.FS.writeFile(input,new Uint8Array(await file.arrayBuffer()));
    const credentials = unlock ? ["--password="+password] : [];
    const encrypted = pdf.callMain([...credentials,"--is-encrypted",input])===0 || invalid;
    if (invalid && unlock) throw Error();
    if (encrypted!==unlock) {
      postMessage({error:encrypted ? "El PDF ya está protegido. Desbloquéalo primero con la contraseña actual." :
        "No se detectó cifrado. Comprueba que el PDF sea válido y esté protegido."});
      return;
    }
    const args = unlock ? ["--password="+password,"--decrypt"] :
      ["--encrypt","--user-password="+password,"--owner-password="+crypto.randomUUID()+crypto.randomUUID(),"--bits=256","--"];
    const code = pdf.callMain([...args,input,output]);
    if (code!==0 && code!==3) throw Error();
    const result = pdf.FS.readFile(output);
    if (!result.length || (pdf.callMain(["--password="+password,"--is-encrypted",output])===0)===unlock) throw Error();
    postMessage({result,warning:code===3},[result.buffer]);
  } catch {
    postMessage({error:invalid ? "La contraseña no es correcta. Inténtalo de nuevo." :
      "No se pudo procesar el PDF. Comprueba el archivo y vuelve a intentarlo."});
  }
};
