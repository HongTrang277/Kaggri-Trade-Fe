import { Injectable, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { map } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiResponse } from '../models/api-response.model';

export interface AssistantCard {
  type: 'TABLE'|'PRODUCTS'|'FORECAST'|'KNOWLEDGE';
  title:string; rows:Record<string,unknown>[]; source:string; retrievedAt:string; route?:string; note?:string;
}
export interface AssistantMessage {id:string; role:'USER'|'ASSISTANT'; content:string; status:string; structuredContent?:AssistantCard[]; createdAt:string}
export interface AssistantConversation {id:string; title:string; updatedAt:string}
export interface AssistantContext {page?:string; checkoutQuoteId?:string; productSlug?:string}
@Injectable({providedIn:'root'})
export class AssistantApiService {
  private http=inject(HttpClient);
  private url=environment.apiUrl+'/assistant';
  readonly checkoutQuoteId=signal<string|undefined>(undefined);
  readonly launchRequest=signal(0);
  openCheckout(){this.launchRequest.update(n=>n+1);}
  capabilities(){return this.http.get<ApiResponse<{available:boolean;model:string}>>(this.url+'/capabilities').pipe(map(r=>r.data));}
  list(){return this.http.get<ApiResponse<AssistantConversation[]>>(this.url+'/conversations').pipe(map(r=>r.data));}
  create(){return this.http.post<ApiResponse<AssistantConversation>>(this.url+'/conversations',{}).pipe(map(r=>r.data));}
  messages(id:string,page=1){return this.http.get<ApiResponse<AssistantMessage[]>>(this.url+'/conversations/'+id+'/messages',{params:{page}}).pipe(map(r=>r.data));}
  send(id:string,message:string,context:AssistantContext,clientMessageId:string){return this.http.post<ApiResponse<AssistantMessage>>(this.url+'/conversations/'+id+'/messages',{message,context,clientMessageId}).pipe(map(r=>r.data));}
  delete(id:string){return this.http.delete(this.url+'/conversations/'+id);}
}
