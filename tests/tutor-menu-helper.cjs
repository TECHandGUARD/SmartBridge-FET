const assert=require('node:assert/strict');
async function openTutorMenu(page){
 const menu=page.getByRole('navigation',{name:'Tutor workspace sections'});
 await menu.waitFor();
 const toggle=menu.getByRole('button',{name:'All workspace tools'});
 if(await toggle.isVisible()){
  if(await toggle.getAttribute('aria-expanded')==='false')await toggle.press('Enter');
  assert.equal(await toggle.getAttribute('aria-expanded'),'true');
 }
 return menu;
}
module.exports={openTutorMenu};
