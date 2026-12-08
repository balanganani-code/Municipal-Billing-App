Folder Structure:
Each component of the billing platform has a directory to store and manage its own components. Each directory has its README.md for additional details.

Directory | Use
Infra | Contains the IaaC that creates and maintains the cloud infrastructure
Mobile_App | Contains the mobile application (Android) code
SQL | Contains the SQL script to create the table and a SQL script to create dummy data
Web_App | Contains the web application code

City of Johannesburg – My Account is an Android mobile application designed to provide residents with convenient access to their municipal account information.

The application aims to simplify how residents interact with municipal billing services by providing a centralised platform where they can view their properties, monitor outstanding balances, access invoices, review payment information and submit account-related queries.

This project was developed as part of an academic group project, with the Android application focusing on the frontend and integration with backend services.

Features

User Authentication: Secure user authentication and access to account information.

Dashboard: Overview of the resident's municipal account and outstanding balance.

Property Management: View properties linked to the authenticated resident.

Billing Management: Access municipal invoices and outstanding amounts.

Invoice Details: View detailed invoice information and municipal service charges.

Payment History: View payment records associated with the municipal account.

Account Queries: Submit queries relating to municipal billing and account discrepancies.

Profile Management: View and manage resident profile information.

Technologies used & Purpose. 

Kotlin-Android application development

XML-User interface design

Android Studio-Development environment

REST APIs-Communication with backend services

Microsoft Entra ID-Authentication and identity management

Git-Version control

GitHub / Azure DevOps-Source code management


Application Architecture

The mobile application communicates with backend services through REST APIs to retrieve and manage resident account information.

The backend handles data storage, business logic and authentication, while the Android application provides the user interface and communicates with the available services.

API Integration

The application integrates with endpoints responsible for:

Retrieving resident information.

Retrieving linked properties.

Retrieving municipal invoices.

Retrieving payment records.

Retrieving individual invoice details.

User Interface

The application includes the following main sections:

Home – Municipal account overview.

Bills – Invoice and billing information.

Profile – Resident account information.

Installation and Setup

Prerequisites

Android Studio

Android SDK

Kotlin support

Git

Access to the configured backend services

Project Status

This application was developed for educational and demonstration purposes as part of a group software engineering project.

Some functionalities depend on backend API availability and the configured authentication environment.

Security

The application is designed to use authenticated access to resident account information.

Sensitive credentials, authentication tokens and private configuration files should not be committed to the source code repository.

Disclaimer

This is an academic project and is not an official City of Johannesburg application. It is not affiliated with, endorsed by or maintained by the City of Johannesburg.

Contributors

Developed as part of a collaborative software engineering project at Eduvos.

Project: City of Johannesburg – My Account
Platform: Android
Language: Kotlin
UI: XML
Development Environment: Android Studio

<img width="234" height="394" alt="Screenshot 2026-10-27 201348" src="https://github.com/user-attachments/assets/cea2b6bd-b155-4d57-87b2-adbd11f63730" />
<img width="299" height="388" alt="Screenshot 2026-10-27 201314" src="https://github.com/user-attachments/assets/25df6912-0d26-40b0-867c-6ceaf5a3884a" />
<img width="212" height="191" alt="Screenshot 2026-10-27 201239" src="https://github.com/user-attachments/assets/03c164c0-babb-4eb5-ad8c-db904c4dca4a" />
<img width="233" height="322" alt="Screenshot 2026-10-27 201225" src="https://github.com/user-attachments/assets/4390da5f-916d-4296-a429-586fc8bba2a2" />
<img width="293" height="376" alt="Screenshot 2026-10-27 201208" src="https://github.com/user-attachments/assets/16f76605-bbfe-4619-80d9-b970ba146ed1" />
<img width="348" height="670" alt="Screenshot 2026-10-27 201158" src="https://github.com/user-attachments/assets/34b6b152-5c58-47c4-8204-3208f993c9cd" />
<img width="216" height="321" alt="Screenshot 2026-10-27 200905" src="https://github.com/user-attachments/assets/b8edb7ce-6fd7-49bf-acd6-c40df9764742" />
<img width="244" height="85" alt="Screenshot 2026-10-27 200834" src="https://github.com/user-attachments/assets/930b4b1b-57ce-4cb7-8c73-2ded094c8f7e" />
<img width="251" height="379" alt="Screenshot 2026-10-27 200810" src="https://github.com/user-attachments/assets/30cdb4aa-958b-4a23-a233-2337f1d2fb9f" />
<img width="225" height="379" alt="Screenshot 2026-10-27 200759" src="https://github.com/user-attachments/assets/284e509a-76e6-42b5-b2e6-22930b729907" />
<img width="259" height="374" alt="Screenshot 2026-10-27 200633" src="https://github.com/user-attachments/assets/4dc0246b-6543-4d42-b856-049b8e7c758b" />
<img width="235" height="367" alt="Screenshot 2026-10-27 200541" src="https://github.com/user-attachments/assets/1eecb4ef-9027-45f0-8a67-11610cd17cd9" />
<img width="233" height="172" alt="Screenshot 2026-10-27 200525" src="https://github.com/user-attachments/assets/db4658cf-73cb-49ac-a2a4-9659ce33e229" />
<img width="308" height="246" alt="Screenshot 2026-10-27 200502" src="https://github.com/user-attachments/assets/8e3f27ec-b1ca-4e9c-a28d-79f1013b0a26" />
<img width="321" height="112" alt="Screenshot 2026-10-27 200444" src="https://github.com/user-attachments/assets/e7c45720-f80f-4caf-bdd0-9e747cbd5830" />
<img width="231" height="70" alt="Screenshot 2026-10-27 200433" src="https://github.com/user-attachments/assets/c848effd-5f2b-47bc-aca1-6ad4ba72d5ff" />
<img width="307" height="402" alt="Screenshot 2026-10-27 200411" src="https://github.com/user-attachments/assets/c662d7f3-44b1-4145-9959-927b3bbf0b40" />
<img width="278" height="238" alt="Screenshot 2026-10-27 200304" src="https://github.com/user-attachments/assets/876244f7-7219-40c0-96a5-5c5d15a7b0de" />
<img width="182" height="314" alt="Screenshot 2026-10-27 200224" src="https://github.com/user-attachments/assets/0a757f84-4eff-4fe4-8c06-047dd58504fd" />
<img width="180" height="317" alt="Screenshot 2026-10-27 200157" src="https://github.com/user-attachments/assets/fa791adb-5f16-4cbc-b885-7f44411a9ea6" />
<img width="302" height="312" alt="Screenshot 2026-10-27 200130" src="https://github.com/user-attachments/assets/451ed63f-2f5e-4e74-a897-aee1fa8421b1" />
<img width="376" height="191" alt="Screenshot 2026-10-27 200054" src="https://github.com/user-attachments/assets/9306e0c7-ef08-4424-adf3-b3155bb64cc9" />
<img width="437" height="350" alt="Screenshot 2026-10-27 200024" src="https://github.com/user-attachments/assets/ab872683-3f67-4f5c-8378-617d963364e2" />
<img width="171" height="198" alt="Screenshot 2026-10-27 200013" src="https://github.com/user-attachments/assets/200f34ba-2d8e-4e9a-8361-e37947a472b9" />
<img width="333" height="335" alt="Screenshot 2026-10-27 195939" src="https://github.com/user-attachments/assets/a2cd479e-ca54-42bc-abb3-f098cf06e90d" />
<img width="460" height="318" alt="Screenshot 2026-10-27 195926" src="https://github.com/user-attachments/assets/baf230ec-a3e2-45ac-94b3-86ab888a3d98" />
<img width="188" height="294" alt="Screenshot 2026-10-27 195857" src="https://github.com/user-attachments/assets/ca2d25ab-1a1a-4e44-860e-138b62db5f32" />
<img width="362" height="292" alt="Screenshot 2026-10-27 195829" src="https://github.com/user-attachments/assets/9660c22d-86d5-4893-b375-7bee619b7055" />
<img width="179" height="154" alt="Screenshot 2026-10-27 195813" src="https://github.com/user-attachments/assets/40f1c031-57e3-4bf6-9297-6628ebdc005f" />
<img width="185" height="276" alt="Screenshot 2026-10-27 195801" src="https://github.com/user-attachments/assets/bac20960-0db7-43d1-903a-cb25858c1b53" />
<img width="188" height="292" alt="Screenshot 2026-10-27 195747" src="https://github.com/user-attachments/assets/43d6e4e1-1701-4b54-8e70-3aebcd94c844" />
<img width="307" height="318" alt="Screenshot 2026-10-27 195719" src="https://github.com/user-attachments/assets/82cdf6e5-c7ac-4435-a9a1-13113ddcb4d9" />
<img width="183" height="351" alt="Screenshot 2026-10-27 195707" src="https://github.com/user-attachments/assets/8d91e650-2e29-429f-8d17-8437b1de0fe6" />
<img width="169" height="306" alt="Screenshot 2026-10-27 195647" src="https://github.com/user-attachments/assets/7b4544be-9fad-4920-81d5-2df1cbea51f6" />
<img width="206" height="395" alt="Screenshot 2026-10-27 195300" src="https://github.com/user-attachments/assets/46eabdaa-ea83-4745-b66e-6f6e098962c5" />
