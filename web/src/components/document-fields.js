// SPDX-License-Identifier: GPL-3.0-only
import {createElement,useEffect,useRef} from "react";
import {mountFields} from "../lib/doc-fields.js";
export function DocumentFields({tool,file,settings,update}){
  const root=useRef(null),latest=useRef(update);
  latest.current=update;
  useEffect(()=>{
    const clear={password:"",formValues:null,area:null,signature:""};
    latest.current(clear);
    return mountFields(root.current,tool,file,{...settings,...clear},patch=>latest.current(patch));
  },[file,tool.slug]);
  return createElement("div",{ref:root});
}
