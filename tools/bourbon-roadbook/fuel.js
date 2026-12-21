window.extraFuel=values=>{
 const [miles,mpg,rate]=values.map(Number)
 if(values.some(v=>!v.trim())||miles<0||mpg<.1||rate<0)return NaN
 return Math.round(miles/mpg*rate*100)
}
