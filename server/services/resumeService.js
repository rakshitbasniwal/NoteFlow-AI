import PDFDocument from 'pdfkit';
import {
  AlignmentType,
  BorderStyle,
  Document,
  HeadingLevel,
  Packer,
  Paragraph,
  TextRun,
} from 'docx';
import { extractFromDocx, extractFromPdf } from './documentService.js';

const SKILL_TAXONOMY = {
  Languages: ['javascript', 'typescript', 'python', 'java', 'c++', 'c#', 'go', 'rust', 'sql', 'html', 'css', 'php', 'ruby', 'kotlin', 'swift', 'r'],
  Frontend: ['react', 'next.js', 'nextjs', 'vue', 'angular', 'tailwind', 'redux', 'vite', 'webpack', 'bootstrap', 'sass', 'figma', 'ui/ux'],
  Backend: ['node.js', 'nodejs', 'express', 'fastapi', 'django', 'flask', 'spring boot', 'graphql', 'rest api', 'microservices', 'websockets', 'grpc'],
  Databases: ['mongodb', 'postgresql', 'postgres', 'mysql', 'redis', 'sqlite', 'firebase', 'supabase', 'elasticsearch', 'dynamodb', 'oracle'],
  'Cloud & DevOps': ['aws', 'azure', 'gcp', 'docker', 'kubernetes', 'ci/cd', 'github actions', 'jenkins', 'terraform', 'linux', 'nginx', 'vercel', 'netlify'],
  'AI / Data': ['machine learning', 'deep learning', 'nlp', 'llm', 'openai', 'gemini', 'langchain', 'pytorch', 'tensorflow', 'scikit-learn', 'pandas', 'numpy', 'ocr', 'rag', 'computer vision'],
  'Soft Skills': ['leadership', 'communication', 'collaboration', 'agile', 'scrum', 'problem solving', 'mentoring', 'project management', 'stakeholder'],
};

const ACTION_VERBS = [
  'developed', 'built', 'designed', 'architected', 'implemented', 'led', 'managed', 'optimized',
  'reduced', 'increased', 'improved', 'launched', 'automated', 'created', 'delivered', 'scaled',
  'engineered', 'migrated', 'integrated', 'streamlined', 'deployed', 'spearheaded', 'achieved',
  'accelerated', 'mentored', 'analyzed', 'resolved', 'collaborated', 'orchestrated', 'transformed',
];

const STOP = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'have', 'will', 'your', 'are', 'you', 'our',
  'all', 'can', 'not', 'but', 'was', 'were', 'has', 'had', 'been', 'into', 'over', 'more', 'also',
  'about', 'using', 'used', 'work', 'team', 'years', 'experience', 'role', 'strong', 'skills',
  'ability', 'knowledge', 'understanding', 'working', 'good', 'great', 'must', 'should', 'would',
]);

function extractSkills(text = '') {
  const lower = text.toLowerCase();
  const foundByCat = {};
  const allFound = new Set();
  for (const [cat, skills] of Object.entries(SKILL_TAXONOMY)) {
    const matched = [];
    for (const s of skills) {
      const escaped = s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const re = new RegExp(`(?:^|[^a-z0-9])${escaped}(?:$|[^a-z0-9])`, 'i');
      if (re.test(lower)) {
        matched.push(s);
        allFound.add(s);
      }
    }
    if (matched.length) foundByCat[cat] = matched;
  }
  return { foundByCat, allFound: [...allFound] };
}

function extractImportantKeywords(text = '', limit = 25) {
  const words = text.toLowerCase().match(/[a-z][a-z0-9.+#/-]{2,}/g) || [];
  const freq = new Map();
  for (const w of words) {
    if (STOP.has(w) || /^\d+$/.test(w)) continue;
    freq.set(w, (freq.get(w) || 0) + 1);
  }
  return [...freq.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([word]) => word);
}

export async function parseResumeUpload(buffer, originalName = 'resume.pdf', mimeType = '') {
  const lower = originalName.toLowerCase();
  if (lower.endsWith('.docx') || mimeType.includes('wordprocessingml')) {
    const res = await extractFromDocx(buffer);
    return { text: res.text, fileType: 'docx' };
  }
  if (lower.endsWith('.pdf') || mimeType === 'application/pdf') {
    const res = await extractFromPdf(buffer);
    return { text: res.text, fileType: 'pdf', pageCount: res.pageCount };
  }
  return { text: buffer.toString('utf-8').trim(), fileType: 'txt' };
}

async function getAISuggestions(resumeText, jobDescription, baseFindings, aiConfig) {
  if (!aiConfig) return null;
  const prompt = `You are a senior technical recruiter and ATS optimization expert.
Given this resume${jobDescription ? ' and target Job Description' : ''}, provide 5 concrete, specific, high-impact improvements tailored to the actual content.
Return STRICT JSON:
{
  "suggestions": [
    { "category": "Impact|Keywords|Formatting|Summary|Skills", "priority": "high|medium", "title": "short title", "detail": "specific actionable advice referencing resume text", "exampleRewrite": "optional stronger bullet example" }
  ]
}

RESUME:
${resumeText.slice(0, 6000)}

${jobDescription ? `JOB DESCRIPTION:\n${jobDescription.slice(0, 3000)}` : ''}
GAPS DETECTED: ${baseFindings.missingSkills.join(', ') || 'none'}`;

  try {
    if (aiConfig.provider === 'gemini' && aiConfig.gemini?.apiKey) {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(aiConfig.gemini.model)}:generateContent?key=${encodeURIComponent(aiConfig.gemini.apiKey)}`;
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { temperature: 0.3, responseMimeType: 'application/json' },
        }),
      });
      if (res.ok) {
        const data = await res.json();
        const raw = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed.suggestions)) return { suggestions: parsed.suggestions, engine: `Gemini (${aiConfig.gemini.model})` };
      }
    } else if (aiConfig.provider === 'openai' && aiConfig.openai?.apiKey) {
      const res = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${aiConfig.openai.apiKey}` },
        body: JSON.stringify({
          model: aiConfig.openai.model,
          temperature: 0.3,
          response_format: { type: 'json_object' },
          messages: [{ role: 'user', content: prompt }],
        }),
      });
      if (res.ok) {
        const data = await res.json();
        const parsed = JSON.parse(data?.choices?.[0]?.message?.content || '{}');
        if (Array.isArray(parsed.suggestions)) return { suggestions: parsed.suggestions, engine: `OpenAI (${aiConfig.openai.model})` };
      }
    }
  } catch {
    // Fallback cleanly to deterministic suggestions below
  }
  return null;
}

const WEAK_PHRASES = [
  { pattern: /\b(passionate about|hardworking|hard-working|team player|go-getter|self-starter|detail-oriented|results-driven)\b/gi, reason: 'Generic cliché — replace with concrete project or metric proof.' },
  { pattern: /\b(responsible for|duties included|helped with|assisted in|worked on|participated in)\b/gi, reason: 'Passive opener — start with a strong action verb (Built, Led, Engineered, Reduced).' },
  { pattern: /\b(interested in|eager to learn|seeking an opportunity)\b/gi, reason: 'Weak phrasing — state your core value and tangible skills instead.' },
  { pattern: /\b(knowledge of|familiar with|basic understanding of)\b/gi, reason: 'Undermines authority — list technologies applied in shipped projects.' },
];

function hasSectionHeading(lines, headingRegex) {
  return lines.some((line) => {
    const clean = line.replace(/^[-*•#:\s]+|[:\s]+$/g, '').trim();
    return clean.length > 0 && clean.length <= 36 && headingRegex.test(clean);
  });
}

function splitResumeSections(lines) {
  const sections = { header: '', skills: '', body: '' };
  let current = 'header';
  for (const line of lines) {
    const clean = line.replace(/^[-*•#:\s]+|[:\s]+$/g, '').trim();
    if (clean.length <= 36) {
      if (/^(technical\s+)?skills?(\s*&\s*tools)?|tech\s+stack|core\s+competencies$/i.test(clean)) {
        current = 'skills';
        continue;
      }
      if (/^(work\s+)?experience|employment(\s+history)?|internships?|projects?|key\s+projects?|academic\s+projects?$/i.test(clean)) {
        current = 'body';
        continue;
      }
      if (/^(education|certifications?|awards?|achievements?|publications?|languages?)$/i.test(clean)) {
        current = 'other';
        continue;
      }
    }
    if (current === 'skills') sections.skills += '\n' + line;
    else if (current === 'body') sections.body += '\n' + line;
    else if (current === 'header') sections.header += '\n' + line;
  }
  return sections;
}

export async function analyzeResume({ resumeText = '', jobDescription = '', fileName = 'Resume', aiConfig = null }) {
  const text = String(resumeText || '').trim();
  if (!text || text.length < 30) {
    throw new Error('Resume text is too short to analyze. Upload a PDF/DOCX resume or paste full text.');
  }
  const lower = text.toLowerCase();
  const words = text.split(/\s+/).filter(Boolean);
  const wordCount = words.length;
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
  const sectionBuckets = splitResumeSections(lines);
  const strengths = [];

  // 1. Contact & Profile Links (10%)
  const hasEmail = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/.test(text);
  const hasPhone = /(?:\+?\d[\s\-().]*){10,14}/.test(text);
  const hasLinkedIn = /linkedin\.com\/in\/[a-z0-9\-_%]+/i.test(text);
  const hasGitHub = /(github\.com|gitlab\.com)\/[a-z0-9\-_%]+|portfolio/i.test(text);
  const contactChecks = [
    { label: 'Email address', ok: hasEmail },
    { label: 'Phone number', ok: hasPhone },
    { label: 'LinkedIn profile URL', ok: hasLinkedIn },
    { label: 'GitHub / Portfolio URL', ok: hasGitHub },
  ];
  const contactScore = Math.round(((hasEmail ? 3 : 0) + (hasPhone ? 3 : 0) + (hasLinkedIn ? 2 : 0) + (hasGitHub ? 2 : 0)) / 10 * 100);
  if (contactScore === 100) strengths.push('Complete contact header with email, phone, LinkedIn, and GitHub/Portfolio links.');

  // 2. Section Structure — STRICT heading detection (15%)
  const sections = [
    { key: 'summary', label: 'Summary / Objective', ok: hasSectionHeading(lines, /^(professional\s+)?(summary|objective|profile|about(\s+me)?)$/i) },
    { key: 'experience', label: 'Experience / Internships', ok: hasSectionHeading(lines, /^(work\s+|professional\s+)?(experience|employment|work\s+history|internships?)$/i) },
    { key: 'projects', label: 'Projects', ok: hasSectionHeading(lines, /^(key\s+|academic\s+|personal\s+|selected\s+)?projects?$/i) },
    { key: 'education', label: 'Education', ok: hasSectionHeading(lines, /^(education|academic(\s+background)?|qualifications?)$/i) },
    { key: 'skills', label: 'Skills', ok: hasSectionHeading(lines, /^(technical\s+|core\s+|key\s+)?(skills?|technologies|tech\s+stack|competencies)(\s*&\s*tools)?$/i) },
    { key: 'certifications', label: 'Certifications / Awards', ok: hasSectionHeading(lines, /^(certifications?|certificates?|awards?|honors?|achievements?)$/i) },
  ];
  const sectionsPresent = sections.filter((s) => s.ok).length;
  const structureScore = Math.round((sectionsPresent / sections.length) * 100);
  if (sectionsPresent >= 5) strengths.push(`Strong ATS section layout (${sectionsPresent}/6 standard headings detected).`);

  // 3. Action Verbs & Quantified Impact (25%)
  const foundVerbs = ACTION_VERBS.filter((v) => new RegExp(`\\b${v}\\b`, 'i').test(text));
  const metricMatches =
    text.match(
      /\b\d+(?:\.\d+)?%|\$[\d,]+|₹[\d,]+|\b\d+x\b|\b\d+\+\s*(?:users|customers|projects|apis|ms|pages|downloads|requests|commits|stars|members|students)?|\b(?:latency|speed|accuracy|uptime|score|cgpa|gpa)\s*(?:of|by|:)?\s*\d+(?:\.\d+)?/gi
    ) || [];
  const verbRatio = Math.min(1, foundVerbs.length / 10);
  const metricRatio = Math.min(1, metricMatches.length / 6);
  const impactScore = Math.round((verbRatio * 0.5 + metricRatio * 0.5) * 100);
  if (metricMatches.length >= 4) strengths.push(`Good use of quantified metrics (${metricMatches.length} numeric outcomes found).`);

  // 4. Writing Quality & Clarity (15%)
  const weakPhrases = [];
  for (const rule of WEAK_PHRASES) {
    const matches = text.match(rule.pattern) || [];
    for (const m of new Set(matches.map((x) => x.trim()))) {
      weakPhrases.push({ phrase: m, reason: rule.reason });
    }
  }
  const pronounCount = (text.match(/\b(I|me|my|myself)\b/g) || []).length;
  const longBullets = lines.filter((l) => /^[-*•▪◦‣]\s+/.test(l) && l.split(/\s+/).length > 34).length;
  let writingScore = 100;
  writingScore -= Math.min(40, weakPhrases.length * 11);
  writingScore -= Math.min(20, pronounCount * 7);
  writingScore -= Math.min(18, longBullets * 6);
  writingScore = Math.max(25, writingScore);
  if (weakPhrases.length === 0 && pronounCount === 0) strengths.push('Crisp, third-person, cliché-free technical writing.');

  // 5. ATS Formatting & Readability (10%)
  const idealLengthOk = wordCount >= 300 && wordCount <= 900;
  const bulletLines = lines.filter((l) => /^[-*•▪◦‣]\s+/.test(l)).length;
  const hasGoodBullets = bulletLines >= 5;
  const dateRanges = text.match(/\b(?:20\d{2}|19\d{2})\s*[-–—to]+\s*(?:20\d{2}|present|current|now)\b/gi) || [];
  const hasDates = dateRanges.length >= 1;
  const noWeirdChars = !/[\uFFFD□■]/.test(text);
  const formattingIssues = [];
  if (wordCount < 300) formattingIssues.push(`Resume is short (${wordCount} words). Aim for 350–750 words with rich project outcomes.`);
  if (wordCount > 900) formattingIssues.push(`Resume is dense (${wordCount} words). Trim older bullets to stay crisp on 1–2 pages.`);
  if (!hasGoodBullets) formattingIssues.push(`Only ${bulletLines} bullet line(s) detected. Use 5–12 concise bullets starting with action verbs.`);
  if (!hasDates) formattingIssues.push('No consistent date ranges (e.g. "2024 – Present") detected for education or roles.');
  if (!noWeirdChars) formattingIssues.push('Special replacement glyphs detected — verify font encoding before exporting.');
  if (pronounCount > 0) formattingIssues.push(`Found ${pronounCount} first-person pronoun(s) ("I", "my"). Resumes should omit personal pronouns.`);
  const formattingScore = Math.round(
    (idealLengthOk ? 35 : 15) +
    (hasGoodBullets ? 30 : 12) +
    (hasDates ? 20 : 8) +
    (noWeirdChars ? 15 : 5)
  );

  // 6. Skills & JD Keyword Match + CONTEXTUAL PROOF (25%)
  const resumeSkills = extractSkills(text);
  const bodyLower = (sectionBuckets.body || text).toLowerCase();
  const skillsInContext = [];
  const skillsOnlyListed = [];
  for (const s of resumeSkills.allFound) {
    const esc = s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const occurrences = (bodyLower.match(new RegExp(`(?:^|[^a-z0-9])${esc}(?:$|[^a-z0-9])`, 'gi')) || []).length;
    if (sectionBuckets.body && occurrences >= 1) skillsInContext.push(s);
    else if (!sectionBuckets.body && occurrences >= 2) skillsInContext.push(s);
    else skillsOnlyListed.push(s);
  }

  let jdMatch = null;
  let keywordScore = 0;
  let missingSkills = [];
  let matchedKeywords = [...resumeSkills.allFound];

  if (jobDescription && jobDescription.trim().length > 25) {
    const jdSkills = extractSkills(jobDescription);
    const jdTopKeywords = extractImportantKeywords(jobDescription, 24);
    const matchedSkillsList = jdSkills.allFound.filter((s) => resumeSkills.allFound.includes(s));
    missingSkills = jdSkills.allFound.filter((s) => !resumeSkills.allFound.includes(s));

    const kwMatched = jdTopKeywords.filter((k) => lower.includes(k));
    const kwMissing = jdTopKeywords.filter((k) => !lower.includes(k) && !missingSkills.includes(k)).slice(0, 12);

    const skillPct = jdSkills.allFound.length ? matchedSkillsList.length / jdSkills.allFound.length : 0.65;
    const kwPct = jdTopKeywords.length ? kwMatched.length / jdTopKeywords.length : 0.65;
    keywordScore = Math.round((skillPct * 0.65 + kwPct * 0.35) * 100);
    matchedKeywords = [...new Set([...matchedSkillsList, ...kwMatched])];

    jdMatch = {
      score: keywordScore,
      matchedSkills: matchedSkillsList,
      missingSkills,
      matchedKeywords: kwMatched,
      missingKeywords: kwMissing,
      totalJdSkills: jdSkills.allFound.length,
    };
    if (keywordScore >= 75) strengths.push(`Strong job description alignment (${keywordScore}% keyword & skill match).`);
  } else {
    // Stricter baseline: require BOTH breadth (16+ skills) AND proven usage in projects/experience!
    const breadthScore = Math.min(100, Math.round((resumeSkills.allFound.length / 16) * 100));
    const proofRatio = resumeSkills.allFound.length ? skillsInContext.length / resumeSkills.allFound.length : 0;
    const contextScore = Math.min(100, Math.round(proofRatio * 100));
    keywordScore = Math.round(breadthScore * 0.6 + contextScore * 0.4);

    const baseline = ['typescript', 'git', 'rest api', 'sql', 'docker', 'ci/cd', 'testing', 'aws', 'python'];
    missingSkills = baseline.filter((b) => !resumeSkills.allFound.includes(b)).slice(0, 6);
  }

  // Weighted Total ATS Score (strict, realistic industry weighting)
  const atsScore = Math.round(
    keywordScore * 0.25 +
    impactScore * 0.25 +
    structureScore * 0.15 +
    writingScore * 0.15 +
    formattingScore * 0.1 +
    contactScore * 0.1
  );

  // Build grounded rule-based suggestions
  const fallbackSuggestions = [];
  if (!jobDescription?.trim()) {
    fallbackSuggestions.push({
      category: 'Keywords',
      priority: 'high',
      title: 'Paste a target Job Description for exact ATS scoring',
      detail: 'Without a JD, keyword matching runs against general software engineering baselines. Paste a real posting to reveal exact missing role keywords.',
    });
  }
  if (weakPhrases.length > 0) {
    fallbackSuggestions.push({
      category: 'Writing',
      priority: 'high',
      title: `Replace ${weakPhrases.length} weak phrase(s) / cliché(s)`,
      detail: `Detected phrases like "${weakPhrases.slice(0, 3).map((w) => w.phrase).join('", "')}". ${weakPhrases[0].reason}`,
      exampleRewrite: `Full-stack developer who built React/Node.js platforms serving 1,000+ users, cutting API latency by 35%.`,
    });
  }
  if (metricMatches.length < 4) {
    fallbackSuggestions.push({
      category: 'Impact',
      priority: 'high',
      title: 'Quantify achievements with numbers and metrics',
      detail: `Only ${metricMatches.length} measurable metric(s) found. Add concrete outcomes (%, $, ₹, latency, users, accuracy, rank).`,
      exampleRewrite: `Improved API response time by 42% and reduced database query time from 420ms to 85ms via MongoDB indexing.`,
    });
  }
  if (skillsOnlyListed.length >= 3) {
    fallbackSuggestions.push({
      category: 'Skills',
      priority: 'medium',
      title: `Prove ${skillsOnlyListed.length} listed skill(s) inside project/experience bullets`,
      detail: `Skills like ${skillsOnlyListed.slice(0, 5).join(', ')} appear only in your Skills list. Mention them inside actual project accomplishments so recruiters trust your proficiency.`,
    });
  }
  if (missingSkills.length) {
    fallbackSuggestions.push({
      category: 'Keywords',
      priority: jobDescription ? 'high' : 'medium',
      title: `Target missing skills (${missingSkills.slice(0, 4).join(', ')})`,
      detail: jobDescription
        ? `These skills appear in the job description but were not detected in your resume. Add only those you genuinely know.`
        : `Adding high-demand engineering skills like Git, REST APIs, testing, or Docker boosts ATS discoverability.`,
    });
  }
  if (foundVerbs.length < 6) {
    fallbackSuggestions.push({
      category: 'Impact',
      priority: 'medium',
      title: 'Open bullets with stronger action verbs',
      detail: `Only ${foundVerbs.length} action verb(s) found. Use verbs like Architected, Automated, Built, Engineered, Optimized, Deployed, Scaled.`,
    });
  }
  if (!sections.find((s) => s.key === 'experience')?.ok) {
    fallbackSuggestions.push({
      category: 'Structure',
      priority: 'high',
      title: 'Add an Experience / Internships section heading',
      detail: 'No standalone "EXPERIENCE" or "INTERNSHIPS" heading was detected. Even freelance, open-source, or hackathon roles strengthen student resumes.',
    });
  }
  if (!sections.find((s) => s.key === 'certifications')?.ok) {
    fallbackSuggestions.push({
      category: 'Structure',
      priority: 'medium',
      title: 'Consider adding Certifications / Achievements',
      detail: 'Adding verified courses, hackathons, or coding profiles helps differentiate early-career candidates.',
    });
  }

  const aiResult = await getAISuggestions(text, jobDescription, { missingSkills }, aiConfig);

  return {
    fileName,
    atsScore,
    grade:
      atsScore >= 85 ? 'Excellent' :
      atsScore >= 72 ? 'Strong' :
      atsScore >= 58 ? 'Needs Polish' : 'Weak Match',
    wordCount,
    estimatedPages: Math.max(1, Math.ceil(wordCount / 520)),
    breakdown: [
      { key: 'keywords', label: jobDescription ? 'JD Keyword Match' : 'Skills & Context Proof', score: keywordScore, weight: '25%' },
      { key: 'impact', label: 'Action Verbs & Impact', score: impactScore, weight: '25%' },
      { key: 'structure', label: 'Section Structure', score: structureScore, weight: '15%' },
      { key: 'writing', label: 'Writing Quality & Clarity', score: writingScore, weight: '15%' },
      { key: 'formatting', label: 'ATS Formatting', score: formattingScore, weight: '10%' },
      { key: 'contact', label: 'Contact & Links', score: contactScore, weight: '10%' },
    ],
    contactChecks,
    sections,
    skillsFound: resumeSkills.foundByCat,
    totalSkillsCount: resumeSkills.allFound.length,
    skillsInContext,
    skillsOnlyListed,
    matchedKeywords,
    missingSkills,
    jdMatch,
    strengths,
    weakPhrases: weakPhrases.slice(0, 10),
    actionVerbsFound: foundVerbs.slice(0, 12),
    metricsFound: metricMatches.slice(0, 10),
    formattingIssues,
    suggestions: aiResult?.suggestions || fallbackSuggestions,
    engine: aiResult?.engine || 'Precision ATS Analyzer v2 (Local)',
  };
}

// ---------------------------------------------------------------------------
// Resume Builder Exports (3 Real PDF Templates + Styled Word DOCX)
// ---------------------------------------------------------------------------

export async function exportResumeToPdf(resume = {}, template = 'modern') {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      margin: template === 'modern' ? 0 : 48,
      info: {
        Title: `${resume.fullName || 'Resume'} — NoteFlow AI`,
        Creator: 'NoteFlow AI Resume Intelligence',
      },
    });
    const chunks = [];
    doc.on('data', (c) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const accent = template === 'classic' ? '#1F2937' : template === 'minimal' ? '#0F766E' : '#4F46E5';
    const ink = '#18181B';
    const muted = '#52525B';

    const contactLine = [resume.email, resume.phone, resume.location, resume.linkedin, resume.github]
      .filter(Boolean)
      .join('   •   ');

    if (template === 'modern') {
      // Colored top banner
      doc.rect(0, 0, doc.page.width, 118).fill('#4F46E5');
      doc.fillColor('#FFFFFF').font('Helvetica-Bold').fontSize(24).text(resume.fullName || 'Your Name', 48, 32);
      if (resume.headline) {
        doc.font('Helvetica').fontSize(12).fillColor('#E0E7FF').text(resume.headline, 48, 62);
      }
      if (contactLine) {
        doc.font('Helvetica').fontSize(9).fillColor('#C7D2FE').text(contactLine, 48, 86, { width: doc.page.width - 96 });
      }
      doc.x = 48;
      doc.y = 138;
      doc.page.margins = { top: 44, left: 48, right: 48, bottom: 44 };
    } else if (template === 'classic') {
      doc.font('Times-Bold').fontSize(24).fillColor(ink).text(resume.fullName || 'Your Name', { align: 'center' });
      if (resume.headline) {
        doc.moveDown(0.15).font('Times-Italic').fontSize(11.5).fillColor(muted).text(resume.headline, { align: 'center' });
      }
      if (contactLine) {
        doc.moveDown(0.25).font('Times-Roman').fontSize(9.5).fillColor(muted).text(contactLine, { align: 'center' });
      }
      doc.moveDown(0.5);
      doc.moveTo(48, doc.y).lineTo(doc.page.width - 48, doc.y).strokeColor('#1F2937').lineWidth(1.5).stroke();
      doc.moveDown(0.8);
    } else {
      // minimal
      doc.font('Helvetica-Bold').fontSize(24).fillColor(ink).text(resume.fullName || 'Your Name');
      if (resume.headline) {
        doc.font('Helvetica').fontSize(11.5).fillColor(accent).text(resume.headline);
      }
      if (contactLine) {
        doc.moveDown(0.2).font('Helvetica').fontSize(9).fillColor(muted).text(contactLine);
      }
      doc.moveDown(0.6);
      doc.moveTo(48, doc.y).lineTo(doc.page.width - 48, doc.y).strokeColor('#E4E4E7').lineWidth(1).stroke();
      doc.moveDown(0.8);
    }

    const leftX = 48;
    const width = doc.page.width - 96;
    const headFont = template === 'classic' ? 'Times-Bold' : 'Helvetica-Bold';
    const bodyFont = template === 'classic' ? 'Times-Roman' : 'Helvetica';

    const drawHeading = (label) => {
      if (doc.y > doc.page.height - 90) doc.addPage();
      doc.moveDown(0.4);
      doc.font(headFont).fontSize(10.5).fillColor(accent).text(label.toUpperCase(), leftX, undefined, {
        characterSpacing: 1.1,
      });
      const ry = doc.y + 2;
      doc.moveTo(leftX, ry).lineTo(leftX + width, ry).strokeColor(template === 'modern' ? '#C7D2FE' : '#D4D4D8').lineWidth(0.9).stroke();
      doc.y = ry + 7;
    };

    if (resume.summary) {
      drawHeading('Professional Summary');
      doc.font(bodyFont).fontSize(10).fillColor(ink).text(resume.summary, leftX, undefined, { width, lineGap: 2.5 });
      doc.moveDown(0.35);
    }

    if (Array.isArray(resume.experience) && resume.experience.some((e) => e.role || e.company)) {
      drawHeading('Experience');
      for (const exp of resume.experience) {
        if (!exp.role && !exp.company) continue;
        if (doc.y > doc.page.height - 95) doc.addPage();
        doc.font(headFont).fontSize(10.5).fillColor(ink).text(`${exp.role || ''}${exp.company ? ` — ${exp.company}` : ''}`, leftX, undefined, { width: width - 120, continued: Boolean(exp.period) });
        if (exp.period) {
          doc.font(bodyFont).fontSize(9.5).fillColor(muted).text(`  ${exp.period}`, { align: 'right', width });
        }
        const bullets = String(exp.highlights || '')
          .split('\n')
          .map((l) => l.replace(/^[-*•]\s*/, '').trim())
          .filter(Boolean);
        for (const b of bullets) {
          doc.font(bodyFont).fontSize(9.6).fillColor('#27272A').text(`•  ${b}`, leftX + 8, undefined, { width: width - 10, lineGap: 2 });
        }
        doc.moveDown(0.4);
      }
    }

    if (Array.isArray(resume.projects) && resume.projects.some((p) => p.name)) {
      drawHeading('Projects');
      for (const proj of resume.projects) {
        if (!proj.name) continue;
        if (doc.y > doc.page.height - 80) doc.addPage();
        doc.font(headFont).fontSize(10.2).fillColor(ink).text(`${proj.name}${proj.tech ? `  (${proj.tech})` : ''}`, leftX, undefined, { width });
        if (proj.description) {
          doc.font(bodyFont).fontSize(9.6).fillColor('#27272A').text(proj.description, leftX + 8, undefined, { width: width - 10, lineGap: 2 });
        }
        doc.moveDown(0.35);
      }
    }

    if (Array.isArray(resume.education) && resume.education.some((e) => e.school || e.degree)) {
      drawHeading('Education');
      for (const edu of resume.education) {
        if (!edu.school && !edu.degree) continue;
        doc.font(headFont).fontSize(10.2).fillColor(ink).text(`${edu.degree || ''}${edu.school ? ` — ${edu.school}` : ''}`, leftX, undefined, { width });
        if (edu.year || edu.gpa) {
          doc.font(bodyFont).fontSize(9.5).fillColor(muted).text([edu.year, edu.gpa ? `GPA: ${edu.gpa}` : ''].filter(Boolean).join('  •  '), leftX, undefined, { width });
        }
        doc.moveDown(0.3);
      }
    }

    if (resume.skills) {
      drawHeading('Technical Skills');
      doc.font(bodyFont).fontSize(9.8).fillColor(ink).text(resume.skills, leftX, undefined, { width, lineGap: 2.5 });
    }

    doc.end();
  });
}

export async function exportResumeToDocx(resume = {}, template = 'modern') {
  const accent = template === 'classic' ? '1F2937' : template === 'minimal' ? '0F766E' : '4F46E5';
  const contactLine = [resume.email, resume.phone, resume.location, resume.linkedin, resume.github]
    .filter(Boolean)
    .join('  •  ');

  const sectionTitle = (title) =>
    new Paragraph({
      heading: HeadingLevel.HEADING_2,
      children: [new TextRun({ text: title.toUpperCase(), bold: true, size: 20, color: accent, font: 'Calibri' })],
      border: { bottom: { color: accent, size: 6, style: BorderStyle.SINGLE, space: 3 } },
      spacing: { before: 220, after: 100 },
    });

  const children = [
    new Paragraph({
      alignment: template === 'classic' ? AlignmentType.CENTER : AlignmentType.LEFT,
      children: [new TextRun({ text: resume.fullName || 'Your Name', bold: true, size: 42, color: '18181B', font: 'Calibri' })],
      spacing: { after: 60 },
    }),
  ];

  if (resume.headline) {
    children.push(
      new Paragraph({
        alignment: template === 'classic' ? AlignmentType.CENTER : AlignmentType.LEFT,
        children: [new TextRun({ text: resume.headline, size: 24, color: accent, font: 'Calibri' })],
        spacing: { after: 60 },
      })
    );
  }
  if (contactLine) {
    children.push(
      new Paragraph({
        alignment: template === 'classic' ? AlignmentType.CENTER : AlignmentType.LEFT,
        children: [new TextRun({ text: contactLine, size: 18, color: '52525B', font: 'Calibri' })],
        spacing: { after: 180 },
      })
    );
  }

  if (resume.summary) {
    children.push(sectionTitle('Professional Summary'));
    children.push(new Paragraph({ children: [new TextRun({ text: resume.summary, size: 20, font: 'Calibri' })], spacing: { after: 120 } }));
  }

  if (Array.isArray(resume.experience) && resume.experience.some((e) => e.role || e.company)) {
    children.push(sectionTitle('Experience'));
    for (const exp of resume.experience) {
      if (!exp.role && !exp.company) continue;
      children.push(
        new Paragraph({
          children: [
            new TextRun({ text: `${exp.role || ''}${exp.company ? ` — ${exp.company}` : ''}`, bold: true, size: 21, font: 'Calibri' }),
            ...(exp.period ? [new TextRun({ text: `   (${exp.period})`, italics: true, size: 19, color: '52525B', font: 'Calibri' })] : []),
          ],
          spacing: { before: 100, after: 40 },
        })
      );
      const bullets = String(exp.highlights || '').split('\n').map((l) => l.replace(/^[-*•]\s*/, '').trim()).filter(Boolean);
      for (const b of bullets) {
        children.push(new Paragraph({ bullet: { level: 0 }, children: [new TextRun({ text: b, size: 19, font: 'Calibri' })], spacing: { after: 40 } }));
      }
    }
  }

  if (Array.isArray(resume.projects) && resume.projects.some((p) => p.name)) {
    children.push(sectionTitle('Projects'));
    for (const p of resume.projects) {
      if (!p.name) continue;
      children.push(
        new Paragraph({
          children: [
            new TextRun({ text: p.name, bold: true, size: 20, font: 'Calibri' }),
            ...(p.tech ? [new TextRun({ text: ` (${p.tech})`, italics: true, size: 18, color: '52525B', font: 'Calibri' })] : []),
          ],
          spacing: { before: 80, after: 30 },
        })
      );
      if (p.description) {
        children.push(new Paragraph({ children: [new TextRun({ text: p.description, size: 19, font: 'Calibri' })], spacing: { after: 60 } }));
      }
    }
  }

  if (Array.isArray(resume.education) && resume.education.some((e) => e.school || e.degree)) {
    children.push(sectionTitle('Education'));
    for (const edu of resume.education) {
      if (!edu.school && !edu.degree) continue;
      children.push(
        new Paragraph({
          children: [
            new TextRun({ text: `${edu.degree || ''}${edu.school ? ` — ${edu.school}` : ''}`, bold: true, size: 20, font: 'Calibri' }),
            ...(edu.year || edu.gpa ? [new TextRun({ text: `   ${[edu.year, edu.gpa ? `GPA ${edu.gpa}` : ''].filter(Boolean).join(' • ')}`, size: 18, color: '52525B', font: 'Calibri' })] : []),
          ],
          spacing: { after: 60 },
        })
      );
    }
  }

  if (resume.skills) {
    children.push(sectionTitle('Skills'));
    children.push(new Paragraph({ children: [new TextRun({ text: resume.skills, size: 20, font: 'Calibri' })] }));
  }

  const doc = new Document({
    creator: 'NoteFlow AI',
    title: `${resume.fullName || 'Resume'}`,
    sections: [{ properties: { page: { margin: { top: 820, bottom: 820, left: 900, right: 900 } } }, children }],
  });

  return Packer.toBuffer(doc);
}
