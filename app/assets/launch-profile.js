const storageKey = "q2.local-launches.v1";
export function readLaunches() {
  try {const rows=JSON.parse(localStorage.getItem(storageKey)||"[]");return Array.isArray(rows)?rows.filter(r=>r && typeof r.mint==="string"):[];} catch {return [];}
}
export function rememberLaunch(record) {
  const rows=readLaunches().filter(r=>r.mint!==record.mint);
  localStorage.setItem(storageKey,JSON.stringify([record,...rows].slice(0,24)));
}
export async function thumbnail(file) {
  if(!file)return "";
  if(!["image/png","image/jpeg","image/webp"].includes(file.type)||file.size>4*1024*1024)throw Error("Choose a PNG, JPG or WebP image under 4 MB.");
  const image=await createImageBitmap(file);
  try {
    const canvas=document.createElement("canvas");canvas.width=canvas.height=160;
    const side=Math.min(image.width,image.height);
    canvas.getContext("2d").drawImage(image,(image.width-side)/2,(image.height-side)/2,side,side,0,0,160,160);
    return canvas.toDataURL("image/webp",0.82);
  } finally {image.close();}
}
class LaunchShelf extends HTMLElement {
  connectedCallback() {
    const registry=this.getAttribute("view")==="registry";
    this.innerHTML=`<section class="launch-shelf"><header><h2>${registry?"Registered agent identities":"Your launches"}</h2><a href="${new URL("../launch/",import.meta.url).href}">Launch a coin &#8599;</a></header><div class="shelf-rows"></div></section>`;
    const rows=readLaunches(), body=this.querySelector(".shelf-rows");
    if(!rows.length){body.textContent=registry?"Confirmed local launches on this device will show their mint and agent key fingerprint here.":"No confirmed launches on this device yet.";return;}
    for(const row of rows){
      const item=document.createElement("article"),title=document.createElement("strong"),value=document.createElement("code");
      title.textContent=row.name+" / $"+row.symbol;value.textContent=registry?"Agent key hash: "+row.agentKeyHash:"Mint: "+row.mint;
      item.append(title,value);body.append(item);
    }
  }
}
customElements.define("launch-shelf",LaunchShelf);
