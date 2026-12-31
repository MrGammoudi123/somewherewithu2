import type {Frame,KidPose} from "./painter";
export const actions=["Idle","Walk","Run","Wave","Hug","Laugh","Shy","Curious","Clap","Jump","Reach","Sit","Sleep","Carried","Blink"] as const;
export type Action=typeof actions[number];
export function sample(action:Action,ms:number,reduced=false):Frame{
  const at=(period:number)=>Math.floor(ms/period);
  switch(action){
    case "Idle":{
      const t=ms%4120;
      if(t>3300&&t<3460)return t<3340||t>3420?"squint":"blink";
      return !reduced&&ms%2300>1460?"breathe":"stand";
    }
    case "Walk": return (["walk0","walk1","walk2","walk3"] as const)[at(154)%4];
    case "Run": return (["run0","run1","run2","run3"] as const)[at(reduced?154:96)%4];
    case "Wave":return !reduced&&at(225)%2?"wave1":"wave0";
    case "Hug":return !reduced&&ms%2500>500?"snuggle":"hug";
    case "Clap":return at(reduced?380:210)%2?"clap1":"clap0";
    case "Jump":return reduced?"happy":ms%1400<200?"breathe":ms%1400<550?"jump":ms%1400<750?"breathe":"happy";
    case "Laugh":return !reduced&&at(275)%2?"laugh":"happy";
    default:return action.toLowerCase() as Frame;
  }
}
export function legacy(p:Frame):KidPose{
  if(p.startsWith("run"))return ("walk"+p.slice(-1)) as KidPose;
  if(p.startsWith("wave")||p==="curious")return "reach";
  if(p==="snuggle")return "hug";
  if(p==="laugh")return "happy";
  if(p==="shy")return "stand";
  if(p==="squint")return "blink";
  return p as KidPose;
}
