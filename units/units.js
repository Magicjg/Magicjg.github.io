// Each entry gives the unit name and its size in the category's base unit.
export const categories = {
  Longitud: {
    km:["Kilómetro",1000], mi:["Milla",1609.344], m:["Metro",1], cm:["Centímetro",.01],
    mm:["Milímetro",.001], µm:["Micrómetro",1e-6], in:["Pulgada",.0254], ft:["Pie",.3048],
    yd:["Yarda",.9144], nmi:["Milla náutica",1852]
  },
  Masa: {
    kg:["Kilogramo",1], lb:["Libra",.45359237], g:["Gramo",.001], mg:["Miligramo",1e-6],
    t:["Tonelada métrica",1000], oz:["Onza",.45359237/16]
  },
  Temperatura: {
    "°C":["Celsius",1], "°F":["Fahrenheit",5/9], K:["Kelvin",1]
  },
  Velocidad: {
    "km/h":["Kilómetro por hora",1], mph:["Milla por hora",1.609344],
    "m/s":["Metro por segundo",3.6], kn:["Nudo",1.852], "ft/s":["Pie por segundo",.3048*3.6]
  },
  Almacenamiento: {
    GB:["Gigabyte",1e9], GiB:["Gibibyte",2**30], B:["Byte",1], bit:["Bit",1/8],
    kB:["Kilobyte",1e3], KiB:["Kibibyte",1024], MB:["Megabyte",1e6], MiB:["Mebibyte",2**20],
    TB:["Terabyte",1e12], TiB:["Tebibyte",2**40]
  },
  Tiempo: {
    h:["Hora",3600], min:["Minuto",60], s:["Segundo",1], ms:["Milisegundo",.001],
    d:["Día",86400], sem:["Semana",604800]
  },
  Área: {
    "m²":["Metro cuadrado",1], "ft²":["Pie cuadrado",.3048**2], "km²":["Kilómetro cuadrado",1e6],
    "cm²":["Centímetro cuadrado",.0001], ha:["Hectárea",10000], ac:["Acre",43560*.3048**2],
    "in²":["Pulgada cuadrada",.0254**2], "mi²":["Milla cuadrada",1609.344**2]
  },
  Volumen: {
    L:["Litro",1], "gal US":["Galón líquido de EE. UU.",3.785411784], mL:["Mililitro",.001],
    "m³":["Metro cúbico",1000], "cm³":["Centímetro cúbico",.001], "ft³":["Pie cúbico",.3048**3*1000],
    "gal imp":["Galón imperial",4.54609], "fl oz US":["Onza líquida de EE. UU.",3.785411784/128]
  },
  Ángulo: {
    "°":["Grado",1], rad:["Radián",180/Math.PI], gon:["Grado centesimal",.9], rev:["Vuelta",360]
  },
  Transferencia: {
    Mbps:["Megabit por segundo",1e6], "MB/s":["Megabyte por segundo",8e6],
    bps:["Bit por segundo",1], kbps:["Kilobit por segundo",1000], Gbps:["Gigabit por segundo",1e9],
    "kB/s":["Kilobyte por segundo",8000], "GB/s":["Gigabyte por segundo",8e9],
    "MiB/s":["Mebibyte por segundo",8*2**20]
  }
};

export const absoluteZero = {"°C":-273.15,"°F":-459.67,K:0};

export function convert(group,n,from,to) {
  if (from===to) return n;
  if (group==="Temperatura") {
    if (n===absoluteZero[from]) return absoluteZero[to];
    const c = from==="°F" ? (n-32)*5/9 : from==="K" ? n-273.15 : n;
    return to==="°F" ? c*9/5+32 : to==="K" ? c+273.15 : c;
  }
  const units = categories[group];
  return n*(units[from][1]/units[to][1]);
}
