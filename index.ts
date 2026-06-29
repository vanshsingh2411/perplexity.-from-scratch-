import {tavily} from '@tavily/core';
import 'dotenv/config' ;
import { createAiGateway } from "ai-gateway-provider" ;
import { createUnified } from "ai-gateway-provider/providers/unified" ;
import { generateText, Output } from "ai" ;
import { createSlug } from './createSlug' ;

const aigateway = createAiGateway({

  accountId: "b37b4019b08ca35fbe948a57aeb4feb0",
  gateway: "default",
  apiKey: process.env.CF_AIG_TOKEN,

});

import { createClient } from '@supabase/supabase-js';

import jwt from 'jsonwebtoken';

const unified = createUnified();

import express  from "express" ;

import { FOLLOW_UP_PROMPT_TEMPLATE, PROMPT_TEMPLATE, SYSTEM_PROMPT, SYSTEM_PROMPT_FOR_FOLLOWUP } from './prompt';

import { date, json, string, z } from  'zod' ;

const client = tavily({ apiKey : process.env.TAVILY_API_KEY });

 import {prisma} from "./db"
 import authMiddleware from './middleware/middleware';

 const app = express();

 app.use( express.json() );

 app.post('/signup' , async (req , res) => {


  const  { email , provider , name } = req.body;

    try {
        
       const userdb = await prisma.user.findFirst({ where : { email : email }   })
        

       if( userdb ) {
              
          res.json({ message : "user with this email already exists "} )

            return ;

       }

     const user = await prisma.user.create({

     data : {
            email : email,
            provider : provider ,
            name : name          
        }

   })

    res.json({ message : "created user : " + email});

 }

catch(e : any) {
      res.json(e.message);
   }

})



app.post('/signin' , async(req,res) => {

     const { email , password } = req.body ;


  try {

     const userdb = await prisma.user.findFirst({

             where : {
                        email : email
                }

         })


   if( !userdb  ) {
               
           res.json({
                 message : "user does not exist"
            })

               return ;

        }

        const token = jwt.sign({ userId :  userdb.id} , "secret123" );


      res.json({ 

               message : "signed in",  
               token : token
          
          })

     }


  catch( e : any ) {

       console.log(" unable to signin : " + e.message );

  }


})



app.get('/conversations' , authMiddleware ,  async (req,res) => {


  try {               
          // @ts-ignore 
     const userId = req.userId ;

     const conversiationDb = await prisma.converSation.findMany({

             where : {
               userId : userId 
              },


             select : {
                 
               id : true,
               title : true,
               slug : true
             
          }

        })


     res.json({
          conversiations : conversiationDb
     })


}

  catch( e : any ) {
     res.json( 'error in fetching conversiations : ' + e.message )
  }
})


app.get('/conversation/:conversationId' , authMiddleware ,  async (req,res) => {

   const conversationId = req.query .conversationId?.toString() ;

  try {

     if(!conversationId) { 
       
       res.json({
           message : "converSationId not provided"
       })

       return ;
    }
    
    const converSationDb = await prisma.converSation.findFirst({
            
      where : {     
          id : conversationId,     
       },

     include : {

      messages : {           
      
               orderBy : {          
                      createdAt : 'asc' 
                  }

                 }
      
              }

     })


    res.json({  
            
          converSation : converSationDb

      })

 }

  catch(e : any) {
         res.json( 'error fetching converSation : '  + conversationId );  
    }

})


app.post('/perplexity_ask', authMiddleware, async (req, res) => {
  //      ^^^^^^^^^^^^^^^^
  //      no trailing slash
  //      no :conversationId

  const conversationId = req.query.conversationId   // from ?conversationId=xxx
                      || req.body.conversationId    // from request body

  if (!conversationId) {
    // New conversation logic
  } 
  
  else {
    // Existing conversation logic
    res.json({

         message : "hello from base route"

    })
  }

})


app.post('/perplexity_ask/new' , authMiddleware , async( req , res ) => {


try {

  const query = req.body.query ;

    // @ts-ignore
  const userId = req.userId;

  if( !query ) {
     
    return res.json({ 
         message : "query is null"
    })

  }
 
  const webSearchResponse = await client.search( query ,{  
        searchDepth : "advanced" 
    })

  const  webSearchResult = webSearchResponse.results;

  const prompt = PROMPT_TEMPLATE.replace("{{ WEB_SEARCH_RESULTS }}" , JSON.stringify(webSearchResult)).replace( " {{ USER_QUERY }}" , query );


  const { text } = await generateText({
  
     model: aigateway(unified("workers-ai/@cf/meta/llama-3.3-70b-instruct-fp8-fast")),
     prompt: prompt,     
     
     system : SYSTEM_PROMPT,
    
       //    experimental_output  : Output.object({ 

     //         schema : z.object({
    //         followUps : z.array(z.string()),
   //       answer : z.string()
 //    })
// })

  });

console.log( " from perplexity_ask : " + userId );

 // extract the follow_up from webSearchResult 

const regex = /<question>([\s\S]*?)<\/question>/g;

  // Extracting the matches
const resultPara = JSON.stringify( text );

console.log( 'web search result :' + text );

const questions = [ ...resultPara.matchAll( regex )].map( match => match[1]?.trim()).filter((q): q is string => q !== undefined && q !== '')
 
 if( !questions ) return null ;

 console.log( 'questions : \n ' +  questions[0] );

 const conversationDb = await prisma.converSation.create({


  data : {

               title : query ,
               slug : createSlug( query ),
               userId : userId

         }

})


  if( conversationDb ) {

        console.log( "conversiation id : " + conversationDb.id );
    
   }


 const userMsg = await prisma.message.create({
        
   data : {
                 content : query ,
                 role    : 'User'  ,
                 conversationId : conversationDb.id
           }

  })

 const assistentDb = await prisma.message.create({
 
  data : {    
          
               content : text,
               role    : 'Assistant',
               conversationId : conversationDb.id
         
         }

  })

  // create a new followup

const followupDb = await prisma.followUp.create({
           
   data : {

       questions : questions,
       conversationId : conversationDb.id

   }

  })

  res.header( 'Cache-Control' , 'no-cache' );
  res.header( 'Content-Type' , 'text/event-stream' );
  res.write( text );
  res.write( "\n<SOURCES>\n");
  res.write(  JSON.stringify( webSearchResult.map( result => ({ url : result.url }) ))  );
  res.write( "\n</SOURCES>\n"); 
  res.end();

}

 catch( e:any ) {

        res.json( 'error from perplexity_ask : ' + e.message );
   
   }

})

 // messaging in already existing conversiation

 app.post('/perplexity_ask/:conversationId' , authMiddleware , async(req,res) => {

     const conversationId = req.params.conversationId  // from URL path
                          || req.query.conversationId   // from query string
                          || req.body.conversationId  
     const query  = req.body.query.toString();

       // @ts-ignore
     const userId = req.userId
   
 
 try {


    console.log('from existing conversation route')


    if( !query ){
     
      return res.json({ 
   
           message : "query is null"
   
     })

  }
    
  if( !conversationId ) {
        
       res.json({ 
            message : 'conversationId is null'
      })

       return;
        
 }

// if conversiation exist then just create a new message with the existing converSationId 


const converSationDb = await prisma.converSation.findFirst({
       
       where : { 
           id : conversationId
        }

 });


if( converSationDb ) {

    const webSearchResponse = await client.search(query,{  
        searchDepth : "advanced" 
    })

  const  webSearchResult = webSearchResponse.results;

  const prompt = PROMPT_TEMPLATE.replace("{{ WEB_SEARCH_RESULTS }}" , JSON.stringify(webSearchResult)).replace( " {{ USER_QUERY }}" , query );

  const { text } = await generateText({
  
     model: aigateway(unified("workers-ai/@cf/meta/llama-3.3-70b-instruct-fp8-fast")),
     prompt: prompt,      
     system : SYSTEM_PROMPT,
    
     //    experimental_output  : Output.object({
     
    //         schema : z.object({

    //         followUps : z.array(z.string()),
            
   //       answer : z.string()
 
   //    })
 
   // })
 
 });
   

 const regex = /<question>([\s\S]*?)<\/question>/g;

 // Extracting the matches

const resultPara = JSON.stringify(webSearchResult);

const questions = [...resultPara.matchAll(regex)].map(match => match[1]?.trim()).filter((q): q is string => q !== undefined && q !== '');

 
console.log( 'questions : \n ' +  questions);

 // update the followups of the conversation 

   const updatedFollowUp = await prisma.followUp.update({
         
     where : {
           conversationId : conversationId
      },

     data :  { 
           questions : questions
      }
       
   })

 console.log( "from perplexity_ask : " + userId )

 const userMsg = await prisma.message.create({
 
  data: {
             content : query ,
             role    : 'User' ,
             conversationId : converSationDb.id               
        }

  })

 const assistentDb = await prisma.message.create({
              
      data : {
               content : text,
               role    : 'Assistant',
               conversationId : converSationDb.id

             }

     })


  res.header( 'Cache-Control' , 'no-cache' );
  res.header( 'Content-Type' , 'text/event-stream' );
  res.write(text);
  res.write( "\n<SOURCES>\n");
  res.write(  JSON.stringify( webSearchResult.map(result => ({ url : result.url }) ) ) );
  res.write( "\n</SOURCES>\n"); 
  res.end();

 }

}

 catch( e : any ) {

      res.json({
            message : "error in creating new conversiation"      
        })

   }

})



// user clicked on either of the three followup in  the conversation 
// given converSationId and followUp question number 1,2 or 3 


app.post('/perplexity_ask/follow_up/:conversationId' , authMiddleware , async(req,res ) => {

        // step 1. get existing chat from db
       // step 2. forward full history to LLM
      // step 3. do some context engineering      
     // step 4. stream the response to user

 const conversationId = req.params.conversationId  // from URL path
                          || req.query.conversationId   // from query string
                          || req.body.conversationId  

 const followupNo =  Number( req.body.followupNo )

 try {

      console.log('from follow_up route')

       if( !conversationId ){
          
         res.json({

             message : "converSationId is not provided / wrong "
        
          })
        
         return ;

     }

 // extracting all the messages of the conversation from db 

 let allMessages = await prisma.message.findMany({
        
      where : {
          conversationId : conversationId
      },

      orderBy : {
         createdAt : 'asc'
      }

  })


 const conversationHistory  = allMessages.map( m => ({

         role : m.role == 'User' ? 'user' : 'assistent' ,
         content : m.content

  }))

 console.log( '\n \n conversation history : ' + JSON.stringify(conversationHistory) );
 
   // extract the followUp question from db according to number 1,2 or 3

 const followUp = await prisma.followUp.findFirst({
         
     where : {
           conversationId : conversationId    
       }

  })

if( !followUp ) {

        return ;
 }

    // parse the questions array 


    const question  = followUp.questions[followupNo-1] || ""; // zero based indexing
     
    const prompt = FOLLOW_UP_PROMPT_TEMPLATE.replace("{{ CONVERSATION_HISTORY }}" , JSON.stringify(conversationHistory) ).replace( " {{ FOLLOW_UP }}" , question )
   
    const { text } = await generateText({
  
     model: aigateway(unified("workers-ai/@cf/meta/llama-3.3-70b-instruct-fp8-fast")),
     prompt: prompt,     
     system : SYSTEM_PROMPT_FOR_FOLLOWUP,
    
       //    experimental_output  : Output.object({ 
     //         schema : z.object({
    //         followUps : z.array(z.string()),
   //       answer : z.string()
 //    })
// })

});

  

   
 const regex = /<question>([\s\S]*?)<\/question>/g;

 // Extracting the matches 

 const resultPara = JSON.stringify(text);

 const questions = [...resultPara.matchAll(regex)].map(match => match[1]?.trim()).filter((q): q is string => q !== undefined && q !== '')
   
 console.log( 'questions : \n ' +  questions);

   // update the followups of the conversation 

 const updatedFollowUp = await prisma.followUp.update({ 
         
     where : {
           conversationId : conversationId
      },

     data :  { 
           questions : questions
       }
       
   })

 

  const userMsg = await prisma.message.create({

     data : {

             content : question ,
             role    : 'User' ,
             conversationId : conversationId               
    
            }

  })


const assistentDb = await prisma.message.create({
            
      data : {
               content : text,
               role    : 'Assistant',
               conversationId : conversationId           
            }
  
 })

  res.header( 'Cache-Control' , 'no-cache' );
  res.header( 'Content-Type' , 'text/event-stream' );
  res.write(text);
  res.write( "\n<SOURCES>\n");
  res.write( "\n</SOURCES>\n"); 
  res.end();

}

 catch( e : any ) {

       console.log( e.message() )

   }

})

 function main(){
    app.listen(3000);
 }

 main();