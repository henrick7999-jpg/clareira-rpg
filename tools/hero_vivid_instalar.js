// Junta as quatro folhas geradas por hero_vivid.js (m_combat, m_calm, f_combat, f_calm: .png e .json) ao jogo.
// Uso: node tools/hero_vivid_instalar.js PASTA
const fs=require('fs'),path=require('path'),src=process.argv[2],root=path.join(__dirname,'..'),data={};
for(const g of ['m','f']){data[g]={};for(const set of ['combat','calm']){
  const j=JSON.parse(fs.readFileSync(path.join(src,g+'_'+set+'.json')));
  data[g][set]=set==='combat'?{glow:j.glow,anchors:j.anchors}:{anchors:j.anchors};
  fs.copyFileSync(path.join(src,g+'_'+set+'.png'),path.join(root,'assets',(g==='f'?'hero_f':'hero')+'_vivid'+(set==='calm'?'_calm':'')+'.png'));}}
fs.writeFileSync(path.join(root,'js/vivid-data.js'),'// Gerado junto com os PNGs do modo vivid: brilho da lâmina e âncoras das fitas por [linha][quadro].\r\nconst VIVID_DATA='+JSON.stringify(data)+';\r\n');
