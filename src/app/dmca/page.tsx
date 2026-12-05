import LegalPage from '@/components/LegalPage';
import { company, emailText } from '@/lib/company';
export const metadata = { title: 'DMCA & Copyright | ROOVO' };

const Heading = ({ id, children }: { id?: string; children: React.ReactNode }) => <h2 id={id} className="scroll-mt-24 pt-4 font-display text-lg font-bold">{children}</h2>;

export default function DMCA() {
  return (<LegalPage title="DMCA & Copyright">
    <p>ROOVO respects the intellectual property rights of others. This page explains our compliance with the Digital Millennium Copyright Act (DMCA) and how to report alleged copyright infringement.</p>

    <Heading>Designated DMCA Agent</Heading>
    <p>
      {company.name}<br />
      Address: {company.address}<br />
      Email: {company.email || emailText}<br />
      (Please include "DMCA Notice" in the subject line)
    </p>

    <Heading>Reporting Copyright Infringement</Heading>
    <p>
      If you believe that content hosted on ROOVO infringes your copyright, please provide a written notice (a "takedown notice") containing the following information:
    </p>
    <ol className="list-decimal space-y-2 pl-5">
      <li><strong>A physical or electronic signature</strong> of the copyright owner or a person authorized to act on their behalf.</li>
      <li><strong>Identification</strong> of the copyrighted work claimed to have been infringed.</li>
      <li><strong>Identification</strong> of the material claimed to be infringing and information reasonably sufficient to locate it on ROOVO (including the URL of the material, if applicable).</li>
      <li><strong>Contact information</strong> for the person filing the notice (address, phone number, and email).</li>
      <li><strong>A statement</strong> that you believe in good faith that the use of the material is not authorized by the copyright owner, its agent, or the law.</li>
      <li><strong>A statement</strong> under penalty of perjury that the information in the notice is accurate and that you are the copyright owner or authorized to act on their behalf.</li>
    </ol>

    <p>Send your takedown notice to: <strong>{company.email || emailText}</strong></p>

    <Heading>Counter-Notice</Heading>
    <p>
      If your content was removed by mistake or misidentification, you may file a counter-notice. A counter-notice must include:
    </p>
    <ul className="list-disc space-y-2 pl-5">
      <li>A physical or electronic signature.</li>
      <li>Identification of the material that was removed or disabled and the location at which it appeared before removal.</li>
      <li>A statement that you consent to the jurisdiction of the federal court in the location where ROOVO is operated, and that you will accept service of process from the person who filed the original takedown notice.</li>
      <li>Your name, address, phone number, and email address.</li>
      <li>A statement that you believe in good faith that the material was removed or disabled as a result of error or misidentification of the material.</li>
    </ul>

    <p>Send your counter-notice to: <strong>{company.email || emailText}</strong></p>

    <Heading>Repeat Infringer Policy</Heading>
    <p>
      ROOVO terminates accounts of repeat infringers. A repeat infringer is a user who has been notified of infringement three or more times in a twelve-month period. Users whose accounts are terminated will not be able to create new accounts.
    </p>

    <Heading>Content Ownership at Upload</Heading>
    <p>
      By uploading content to ROOVO, you confirm that you own the rights to that content or have the necessary permissions to upload it. When you upload images or other media, you will be asked to confirm: "I own the rights to this content" before the upload proceeds.
    </p>

    <Heading>Reporting Infringement</Heading>
    <p>
      If you see content on ROOVO that you believe infringes your rights, please use the "Report" button on the content to notify us. We will review the report and take appropriate action, which may include removing the content and/or terminating the uploader's account.
    </p>

    <p>Contact: {company.email || emailText}</p>
  </LegalPage>);
}