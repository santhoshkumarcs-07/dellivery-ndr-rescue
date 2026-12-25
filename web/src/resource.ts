import {useEffect,useState,useCallback} from 'react'
import type {z} from 'zod'
import {request} from './api'

export function useResource<T>(path:string,schema:z.ZodType<T>,live=false){
 const [data,setData]=useState<T>()
 const [error,setError]=useState('')
 const [revision,setRevision]=useState(0)
 const reload=useCallback(()=>setRevision(n=>n+1),[])
 useEffect(()=>{
  const controller=new AbortController()
  let busy=false
  setData(undefined)
  setError('')
  const load=async()=>{
   if(busy)return
   busy=true
   try{
    const result=await request(path,schema,undefined,controller.signal)
    if(!controller.signal.aborted){setData(result);setError('')}
   }catch{
    if(!controller.signal.aborted)setError('Unable to load this view.')
   }finally{busy=false}
  }
  void load()
  if(!live)return ()=>controller.abort()
  const timer=setInterval(load,5000)
  return ()=>{clearInterval(timer);controller.abort()}
 },[path,schema,live,revision])
 return {data,error,reload}
}
