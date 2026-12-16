import {Ajv, Ajv19, Ajv20, formats} from "./vendor/ajv.mjs?v=rc1";

function check({schemas,main,document}) {
  const instance = JSON.parse(document);
  const items = schemas.map(({name,text}) => {
    const schema = JSON.parse(text);
    const url = new URL(name,"https://local.invalid/").href;
    return {name,schema,url};
  });
  const entry = items.find(item => item.name === main);
  const draft = entry.schema?.$schema || "";
  if (draft && !/draft(?:-07|\/2019-09|\/2020-12)\/schema#?$/.test(draft))
    throw Error("Usa JSON Schema Draft 7, 2019-09 o 2020-12.");
  const Engine = draft.includes("2019-09") ? Ajv19 : draft.includes("2020-12") || !draft ? Ajv20 : Ajv;
  const ajv = formats(new Engine({allErrors:true,strict:false,ownProperties:true}));
  for (const {schema,url} of items) {
    if (schema?.$async) throw Error("No se admiten esquemas asíncronos.");
    if (schema?.$id) schema.$id = new URL(schema.$id,url).href;
    ajv.addSchema(schema,url);
  }
  const validate = ajv.getSchema(entry.url);
  if (validate(instance)) return [];
  return validate.errors.map(({instancePath,message,keyword,params}) => {
    const msg = ({
      required:"Falta la propiedad " + params.missingProperty,
      type:"Se esperaba un valor de tipo " + params.type,
      additionalProperties:"Propiedad inesperada " + params.additionalProperty,
      format:"Formato esperado " + params.format,
      enum:"Valores permitidos " + JSON.stringify(params.allowedValues)
    })[keyword] || message;
    return (instancePath || "/") + " · " + msg;
  });
}
self.onmessage = e => {
  try { self.postMessage({errors:check(e.data)}); }
  catch (error) { self.postMessage({failure:error.message}); }
};
