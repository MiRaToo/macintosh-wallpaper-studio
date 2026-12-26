import { tileSize, atlasWidth, atlasHeight } from './cursorPaint'

export const VERTEX = `
attribute vec2 position;
void main(){gl_Position = vec4(position,0.,1.);}
`

// The texture stores the original bits and a soft shadow mask. Projecting
// the grid in the fragment shader keeps individual cells crisp at any DPI.
export const FRAGMENT = `
#extension GL_OES_standard_derivatives : enable
precision highp float;
uniform vec2 viewport;
uniform vec2 plane;
uniform bool singlePanel;
uniform bool smoothEdges;
uniform vec2 origin;
uniform vec3 panelStep;
uniform vec2 rotation;
uniform vec3 ink;
uniform vec3 paper;
uniform vec3 light;
uniform vec3 lens;
uniform vec3 finish;
uniform vec2 sweep;
uniform vec3 curtain;
uniform vec4 pointerField;
uniform sampler2D pattern;
uniform sampler2D cursorAtlas;
uniform vec4 cursorRect;
uniform vec4 clickRing;

float panelRow = 0.;
vec4 sampleMap(vec2 p) {
  if(singlePanel && (any(lessThan(p,vec2(0.)))||any(greaterThanEqual(p,plane))))return vec4(0.);
  vec2 uv = fract(p/plane);
  uv.y = (uv.y+panelRow)*panelStep.z;
  return texture2D(pattern, uv);
}

void main(){
  vec2 screen = vec2(gl_FragCoord.x,viewport.y-gl_FragCoord.y);
  vec2 uv = screen/viewport;
  float unit = min(viewport.x,viewport.y);
  float lane = dot(uv,vec2(.68,.32));
  float loss = 0., ring = 0., glint = 0.;
  vec2 shift = vec2(0.);
  if (sweep.x > -1.) {
    loss = 1.-smoothstep(.02,.39,abs(lane-sweep.x));
  }
  if (sweep.y > -1.) {
    float t = lane-sweep.y;
    float envelope = 1.-smoothstep(0.,.39,abs(t));
    shift.y = .033*envelope*sin(16.*t);
    glint = .12*envelope*cos(t*16.);
  }
  // Use a circular screen-space field before projecting into the drawing.
  // The tilt, zoom and aspect of the paper can't move the interaction.
  if (pointerField.w != 0.) {
    vec2 delta = (screen-pointerField.xy*viewport)/unit;
    float r = length(delta);
    float d = abs(r-pointerField.z);
    float power = abs(pointerField.w);
    ring = power*(1.-smoothstep(0.,.033,d));
    float push;
    if(pointerField.w > 0.) {
      push = .019*power*(1.-smoothstep(0.,.075,d));
    } else {
      float spread = power*(1.-smoothstep(0.,pointerField.z,r));
      push = .061*spread;
      loss = max(loss,spread);
    }
    shift += delta*(push/max(.075,r));
    glint += ring*.18;
  }
  vec2 v = (screen - viewport*.5-shift*unit)/viewport.x;
  vec2 q = vec2(v.x, v.y/lens.y) * lens.x/(1.+lens.z*v.y);
  vec2 p = mat2(rotation.x,-rotation.y,rotation.y,rotation.x)*q + origin;
  // Measure the footprint before wrapping so the join cannot blur a row.
  vec2 dp = max(fwidth(p)*.54, vec2(.0001));
  float step2 = dot(panelStep.xy,panelStep.xy);
  if(step2>0.){
    float index = floor(dot(p,panelStep.xy)/step2+.5);
    p -= panelStep.xy*index;
    if(index!=0. && panelStep.z<1.)panelRow=1.;
  }
  p += plane*.5;
  vec4 tile = sampleMap(floor(p)+.5);
  float bit = tile.r;
  vec2 cell = fract(p)-.5;
  float gap = finish.x;
  float inkScale = 1.;
  if (loss > 0. || ring > 0.) {
    // Each square has a persistent threshold. Contract and drift before
    // disappearing, then retrace the same path on the other side.
    float shrink = smoothstep(.84*tile.b,.84*tile.b+.36,loss);
    float dust = ring*smoothstep(.34,.89,tile.b);
    inkScale = 1.-shrink;
    float size = mix(.58*dust,inkScale,bit);
    gap = 1.-(1.-gap)*size;
    cell -= vec2(.75,-.75)*shrink*(tile.b-.5);
    bit = mix(dust,smoothstep(0.,.22,size),bit);
  }
  float reveal = smoothstep(0.,.55,1.55*curtain.z-.5-dot(uv-.5,curtain.xy));
  gap = 1.-(1.-gap)*reveal;
  inkScale *= reveal;
  bit *= smoothstep(0.,.2,reveal);
  vec2 edge = abs(cell) - vec2(.5-gap*.5);
  float radius = min(.045, gap*.6);
  float corner = length(max(edge+radius,0.))-radius;
  float dist = max(max(edge.x,edge.y),corner);
  float aa = max(dp.x,dp.y);
  // Integrate the square pixel footprint as it shrinks for thumbnails.
  vec2 adjacent = max(vec2(0.),(abs(cell)-.5-gap*.5+dp)/(2.*dp));
  vec2 coverage = clamp((.5-gap*.5-abs(cell)+dp)/(2.*dp),0.,1.) + adjacent;
  float inside = mix(1.-smoothstep(-aa,aa,dist), coverage.x*coverage.y, smoothstep(.06,.24,aa));
  if(smoothEdges && loss==0. && ring==0. && reveal==1.){
    // A moving edge can cover parts of up to four cells. Use one bilinear
    // lookup weighted by their visible areas, keeping the gap transparent.
    vec2 offset=sign(cell)*adjacent/max(coverage,vec2(.00001));
    bit=sampleMap(floor(p)+.5+offset).r;
    inside=coverage.x*coverage.y;
  }
  vec2 drop = vec2(.17,.44);
  vec4 s = sampleMap(p-drop);
  float soft = s.g;
  float contact = s.r;
  float fade = clamp(uv.y*.96 + uv.x*.07,0.,1.);
  vec3 bg = mix(light,paper,fade);
  vec3 pigment = mix(ink,ink*.91,uv.y);
  float relief = finish.z;
  float small = smoothstep(.25,.88,aa);
  float shadow = (.36*soft+.19*contact)*relief*(1.-loss)*reveal*reveal;
  float smallSize = inkScale*(1.-finish.x);
  float shape = mix(bit*inside, sampleMap(p).r * smallSize*smallSize,small);
  float bevel = (cell.x*.3+cell.y)*.045*relief;
  float weight = (finish.y + bevel + glint) * shape;
  vec3 color = mix(bg,pigment,clamp(weight+shadow*(1.-shape*.96),0.,1.));
  float grain = fract(52.982*fract(dot(screen,vec2(.06711056,.00583715))));
  color += (grain-.5)*.0065;
  if(cursorRect.z>0.){
    if(clickRing.w>0.){
      float d=abs(length(screen-clickRing.xy)-clickRing.z);
      float edge=max(1.,cursorRect.z*.9);
      float stroke=max(.5,cursorRect.z*.5);
      color=mix(color,vec3(.09),.6*clickRing.w*(1.-smoothstep(edge-.5,edge+.5,d)));
      color=mix(color,vec3(1.),clickRing.w*(1.-smoothstep(stroke-.5,stroke+.5,d)));
    }
    vec2 spriteCell=floor((screen-cursorRect.xy)/cursorRect.z);
    if(all(greaterThanEqual(spriteCell,vec2(0.)))&&all(lessThan(spriteCell,vec2(${tileSize}.)))){
      vec2 start=vec2(mod(cursorRect.w,3.),floor(cursorRect.w/3.))*${tileSize}.;
      vec4 sprite=texture2D(cursorAtlas,(start+spriteCell+.5)/vec2(${atlasWidth}.,${atlasHeight}.));
      color=mix(color,sprite.rgb,sprite.a);
    }
  }
  gl_FragColor = vec4(color,1.);
}
`
