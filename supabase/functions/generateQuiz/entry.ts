import { validateQuizOutput } from '../../shared/quiz-output.ts';
import { generate } from '../../shared/ai.ts';
import { retrieveLearningEvidence, groundedInstructions } from '../../shared/grounding.ts';
import {consumeQuota,readJson} from '../../shared/api.ts';
import { serverConnection } from "../../shared/config.ts";
import { withHttp, authorize } from "../../shared/http.ts";
import { serve } from "https://deno.land/std@0.177.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

serve(withHttp(async (req) => {
  try {
    const connection = serverConnection();
    const supabase = createClient(connection.url, connection.key, {auth:{persistSession:false, autoRefreshToken:false}});
    const user = await authorize(req, supabase, 'user');
    await consumeQuota(supabase,user.id,'ai');
    const input = await readJson(req);
    const { grade, question_count = 5 } = input;
    const subject = typeof input.subject === 'string' ? input.subject.trim() : input.subject;
    const topic = typeof input.topic === 'string' ? input.topic.trim() : input.topic;
    if(typeof subject!=='string'||subject.length>100||typeof grade!=='string'||!['Grade 10','Grade 11','Grade 12'].includes(grade)||typeof topic!=='string'||topic.length>300||!Number.isInteger(question_count)||question_count<1||question_count>10)return new Response(JSON.stringify({error:'Invalid quiz parameters'}),{status:400,headers:{'Content-Type':'application/json'}});

    if (!subject || !grade || !topic) {
      return new Response(
        JSON.stringify({ error: "subject, grade, and topic are required" }),
        { status: 400, headers: { "Content-Type": "application/json" } }
      );
    }

    const {evidence,sources}=await retrieveLearningEvidence(supabase,String(topic),String(subject),String(grade));
    if(!evidence || !sources.some(source => source.source_type === 'caps_documents')) {
      return new Response(JSON.stringify({error:'No matching indexed CAPS curriculum excerpt was found for this grade, subject and topic. Try a more specific CAPS topic or ask an administrator to index the official curriculum.'}),{status:422,headers:{'Content-Type':'application/json'}});
    }
    const guardrail=groundedInstructions;
    const resourceContext=evidence;
    const capsSourceNumbers = sources.flatMap((source, index) => source.source_type === 'caps_documents' ? [index + 1] : []);

    const prompt = `${guardrail}

${resourceContext}

CAPS curriculum SOURCE numbers: ${capsSourceNumbers.join(', ')}. Other sources are supporting materials only.

Generate a ${question_count}-question multiple choice quiz about "${topic}" for ${grade} ${subject} (CAPS curriculum, South Africa).

Rules:
- Each question must be clear, unambiguous, and grade-appropriate
- Each question must have exactly 4 options (A, B, C, D)
- The correct answer index is 0-based (0=A, 1=B, 2=C, 3=D)
- Each explanation must clearly explain WHY the correct answer is right
- Strictly follow CAPS curriculum scope for ${grade} ${subject}
- Return only a JSON object with questions and an optional topic_summary
- Each question object must include question, options, correct_index, explanation and source_indices (the 1-based SOURCE numbers from the supplied excerpts)
- Cite at least one supplied CAPS curriculum excerpt for each question. If you cannot support the requested scope and number of questions, return {"questions":[]} rather than inventing content.`;

    // Call server-configured Groq using retrieved, approved textbook excerpts
    const { response: textResponse } = await generate(prompt);

    const result = validateQuizOutput(textResponse, question_count, sources);
    if (!result) {
      return new Response(JSON.stringify({ error: 'The draft questions could not be validated against the requested format and indexed sources. Try a narrower topic.' }), {
        status: 422, headers: { 'Content-Type': 'application/json' },
      });
    }

    return new Response(
      JSON.stringify({
        questions: result.questions || [],
        topic_summary: result.topic_summary || "",
        review_required: true,
        resources_used: sources.map((r:any)=>({title:r.title,page:r.page,source_type:r.source_type}))
      }),
      { headers: { "Content-Type": "application/json" } }
    );

  } catch (error) {
    return new Response(
      JSON.stringify({ error: error.message }),
      { status: error.status || 500, headers: { "Content-Type": "application/json" } }
    );
  }
}, 'generate-quiz'));
