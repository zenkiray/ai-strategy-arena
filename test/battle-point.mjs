// Project a world position through the viewer's actual zoom, HUD margins and DPR.
export function battlePoint(page,x,y){
  return page.locator('#battle').evaluate((canvas,[x,y])=>{
    const rect=canvas.getBoundingClientRect();
    const p=canvas.getContext('2d').getTransform().transformPoint({x,y});
    return [rect.left+p.x*rect.width/canvas.width,rect.top+p.y*rect.height/canvas.height];
  },[x,y]);
}
